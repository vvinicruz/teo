# efeitos sonoros suaves, "de vidro": sinos fm, toques curtos, sopros de ar, com reverberação leve.
import numpy as np, wave
SR=48000; D=35.0; N=int(SR*D); L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(11)
def put(sig,t,g=1.0,pan=0.0):
    i=int(t*SR); j=min(N,i+len(sig)); s=sig[:j-i]*g
    L[i:j]+=s*np.sqrt((1-pan)/2); R[i:j]+=s*np.sqrt((1+pan)/2)
def ar(n,a,dec):
    t=np.arange(n)/SR; return np.minimum(1,t/a)*np.exp(-t/dec)
def bell(f,dur=1.2,dec=0.35,idx=1.2,ratio=3.5,a=0.002):
    n=int(dur*SR); t=np.arange(n)/SR; e=ar(n,a,dec); mi=idx*np.exp(-t/(dec*0.4))
    return np.sin(2*np.pi*f*t+mi*np.sin(2*np.pi*f*ratio*t))*e
def glass_ding(f1,f2): # duas notas de vidro, a segunda mais alta
    x=bell(f1,1.0,0.28,0.9,2.76); y=bell(f2,1.2,0.34,0.9,2.76); out=np.zeros(len(y)+int(0.09*SR)); out[:len(x)]+=x; out[int(0.09*SR):]+=y*0.9; return out*0.5
def tick(f=5200): # toque curtinho e macio
    n=int(0.05*SR); t=np.arange(n)/SR; nz=rng.standard_normal(n)*ar(n,0.0003,0.003)
    return (np.sin(2*np.pi*f*t)*ar(n,0.0005,0.006)*0.6+nz*0.25)
def air(dur,rise=True,bright=1.0): # sopro de ar filtrado
    n=int(dur*SR); x=rng.standard_normal(n); X=np.fft.rfft(x); fr=np.fft.rfftfreq(n,1/SR)
    X*=np.exp(-((np.log(fr+1)-np.log(2500*bright))**2)/1.2); y=np.fft.irfft(X,n); y/=np.abs(y).max()+1e-9
    k=np.arange(n)/n; e=(np.sin(np.pi*k**0.6)**2) if rise else np.sin(np.pi*k)**2
    return y*e
def bubble(f0=700,f1=1400,dur=0.12): # bolha subindo
    n=int(dur*SR); fr=np.linspace(f0,f1,n); ph=2*np.pi*np.cumsum(fr)/SR; return np.sin(ph)*ar(n,0.002,0.035)
def thock(): # pouso macio
    n=int(0.25*SR); t=np.arange(n)/SR; fr=180*np.exp(-t*12)+90; return np.sin(2*np.pi*np.cumsum(fr)/SR)*ar(n,0.001,0.06)
def chord(fs,dur=2.8,dec=1.1):
    return sum(bell(f,dur,dec,0.6,2.0,0.01) for f in fs)/len(fs)

notes=[(1318.5,1760),(1174.7,1568),(1318.5,1975.5),(1480,1975.5),(1174.7,1568),(1318.5,1760),(1480,1975.5),(1174.7,1568)]
for k,t in enumerate([0.05,0.85,1.65,2.30,3.3,4.1,5.0,6.2]): put(glass_ding(*notes[k]),t,0.32 if k<4 else 0.2,(-0.4 if k%2 else 0.4))
for t in [3.05,3.3,3.55,3.8,4.05]: put(air(0.35,False,0.8),t,0.06,rng.uniform(-0.6,0.6))
put(air(2.0,False,0.6),8.6,0.10)                   # a bagunça sai de cena
put(air(1.6,True,1.2),11.1,0.28)                   # o celular sobe
put(bell(523.25,2.0,0.8,0.5,2.0,0.02),11.0,0.18)   # respira
put(thock(),12.72,0.35); put(glass_ding(1568,2093),12.75,0.22)
for t in [12.6,12.82,13.04,13.26]: put(tick(),t,0.35,rng.uniform(-0.2,0.2))
for t in [13.65,14.0]: put(tick(4200),t,0.4); 
put(tick(3600),14.35,0.5); put(bubble(600,1300),14.5,0.35)
for t in [15.0,20.6,24.0,25.9,28.0]: put(air(0.7,False,1.6),t-0.35,0.14); put(bell(2637,0.6,0.15,0.4,1.5),t,0.06,0.5)  # gota de vidro
for i in range(6): put(bubble(900,1500,0.08),15.3+i*0.32,0.10,(-0.3+i*0.12))
for i in range(16): put(tick(6000),21.0+(i/16)**1.6*1.2,0.12)
put(air(0.6,False,1.0),24.05,0.15); put(air(0.5,False,1.3),25.5,0.15)
for i in range(4): put(bell(3135.96+i*220,0.5,0.12,1.5,1.41),26.75+i*0.22,0.12,-0.4)
put(bubble(500,1100,0.16),29.3,0.4)
for k in range(10): put(bell(rng.choice([2093,2637,3136,3520,4186]),0.5,0.12,0.3,2.0),29.36+k*0.06,0.06,rng.uniform(-0.8,0.8))
put(chord([523.25,659.25,783.99,1046.5,1318.5]),30.8,0.32)

# reverberação curta (sala clara)
irn=int(0.9*SR); t=np.arange(irn)/SR
def conv(x,seed):
    ir=np.random.default_rng(seed).standard_normal(irn)*np.exp(-t/0.25); ir[:int(0.012*SR)]=0; ir/=np.sqrt((ir**2).sum())
    return np.fft.irfft(np.fft.rfft(x,N+irn)*np.fft.rfft(ir,N+irn))[:N]
L2=L+0.35*conv(L,1); R2=R+0.35*conv(R,2)
m=max(np.abs(L2).max(),np.abs(R2).max()); L2/=max(1,m); R2/=max(1,m)
st=np.stack([L2,R2],1)
with wave.open('audio/sfx.wav','w') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st*32767).astype('<i2').tobytes())
print('ok')

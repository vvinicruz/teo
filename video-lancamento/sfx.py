import numpy as np, wave
SR=48000; D=35.0; N=int(SR*D); out=np.zeros(N)
rng=np.random.default_rng(7)
def put(sig,t,g=1.0):
    i=int(t*SR); j=min(N,i+len(sig)); out[i:j]+=sig[:j-i]*g
def env(n,a=0.003,dec=0.2):
    t=np.arange(n)/SR; return np.minimum(1,t/a)*np.exp(-t/dec)
def tone(fs,dur,dec,a=0.003):
    n=int(dur*SR); t=np.arange(n)/SR; return sum(np.sin(2*np.pi*f*t) for f in fs)/len(fs)*env(n,a,dec)
def noise_sweep(dur,f0,f1,rise=True):
    n=int(dur*SR); x=rng.standard_normal(n); X=np.fft.rfft(x); fr=np.fft.rfftfreq(n,1/SR)
    # banda média do sweep (aproximação): filtro passa-banda largo em torno da média
    fc=(f0+f1)/2; X*=np.exp(-((np.log(fr+1)-np.log(fc))**2)/0.8); y=np.fft.irfft(X,n); y/=np.abs(y).max()+1e-9
    t=np.arange(n)/n; e=(t**2) if rise else np.sin(np.pi*t)**1.5
    return y*e
ping=lambda: tone([1318.5,1975.5],0.5,0.12)
for t in [0.05,0.85,1.65,2.30,3.05,3.95,4.9,5.5]: put(ping(),t,0.35)
put(noise_sweep(0.7,800,3000,False),2.85,0.25)
put(noise_sweep(1.0,300,2500,True),11.15,0.5)
put(noise_sweep(0.6,600,4000,False),24.05,0.3)
put(noise_sweep(0.5,500,3500,False),25.5,0.3)
click=lambda: tone([2200,3300],0.06,0.012,0.0005)
for t in [12.6,12.82,13.04,13.26,13.65,14.0,14.35]: put(click(),t,0.45)
popf=lambda f=520: (lambda n: np.sin(2*np.pi*np.cumsum(np.linspace(f*1.8,f,n))/SR)*env(n,0.002,0.05))(int(0.15*SR))
put(popf(600),14.5,0.5)
for i in range(6): put(popf(900),15.3+i*0.32,0.18)
for i in range(18): put(click(),21.0+ (i/18)**1.6*1.2,0.18)
for i in range(4): put(tone([3000,4710,6130],0.4,0.08),26.75+i*0.22,0.22)
put(popf(420),29.3,0.7)
for k in range(14): put(tone([rng.uniform(2500,6000)],0.3,0.06),29.35+k*0.05,0.08)
put(tone([523.25,659.25,783.99,1046.5],2.5,0.9,0.01),30.8,0.4)
out=np.clip(out,-1,1)
with wave.open('audio/sfx.wav','w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out*32767).astype('<i2').tobytes())
print('ok')

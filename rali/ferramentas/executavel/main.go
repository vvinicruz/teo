// o rali bravo num arquivo só: guarda o jogo dentro dele, serve para este computador (nunca para a rede)
// e abre numa janela própria. fechou a janela, o programa termina. monte com montar.sh.
package main

import (
	"bytes"
	"embed"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"sync"
	"time"
)

//go:embed all:jogo
var dentro embed.FS

// os tempos ficam guardados por endereço: a porta precisa ser sempre a mesma, e as outras são só reserva.
var portas = []int{47813, 47814, 47815}

const senha = "rali bravo aberto"

// escritos aqui porque o go pergunta ao registro do windows, e há computador que responde errado para .js.
var tipos = map[string]string{
	".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
	".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
}

// a página avisa que está aberta por uma conexão que dura enquanto ela existir.
const extra = `<meta name="google" content="notranslate"><link rel="icon" href="icone.png"><script>new EventSource('/aberta')</script></head>`

// presenca diz quando a última janela fechou.
type presenca struct {
	sync.Mutex
	abertas int
	desde   time.Time
	limite  time.Duration
}

func (p *presenca) muda(n int) {
	p.Lock()
	defer p.Unlock()
	p.abertas += n
	p.desde = time.Now()
	p.limite = 6 * time.Second // recarregar a página não encerra o jogo
}

// segura espera uma janela que ainda vai abrir: alguém clicou no programa de novo, talvez com este já se despedindo.
func (p *presenca) segura() {
	p.Lock()
	defer p.Unlock()
	p.desde = time.Now()
	p.limite = time.Minute
}

func (p *presenca) acabou() bool {
	p.Lock()
	defer p.Unlock()
	return p.abertas == 0 && time.Since(p.desde) > p.limite
}

func servidor(jogo fs.FS, p *presenca) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/quem", func(w http.ResponseWriter, _ *http.Request) {
		p.segura()
		io.WriteString(w, senha)
	})
	mux.HandleFunc("/aberta", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-store")
		io.WriteString(w, ": oi\n\n")
		http.NewResponseController(w).Flush()
		p.muda(1)
		defer p.muda(-1)
		<-r.Context().Done()
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		nome := path.Clean(r.URL.Path)[1:]
		if nome == "" {
			nome = "index.html"
		}
		b, err := fs.ReadFile(jogo, nome)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		if nome == "index.html" {
			b = bytes.Replace(b, []byte("</head>"), []byte(extra), 1)
		}
		w.Header().Set("Content-Type", tipos[path.Ext(nome)])
		w.Header().Set("Cache-Control", "no-cache")
		w.Write(b)
	})
	return mux
}

// jaAberto diz se quem ocupa a porta é outro rali bravo.
func jaAberto(url string) bool {
	c := http.Client{Timeout: 2 * time.Second}
	r, err := c.Get(url + "quem")
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 100))
	return string(b) == senha
}

// janela abre o jogo sem abas nem barra de endereço, com um perfil só dele. sem chrome nem edge, usa o navegador padrão.
func janela(url string) error {
	args := []string{"--app=" + url, "--start-maximized", "--no-first-run", "--no-default-browser-check",
		"--disable-background-mode", "--disable-sync", "--disable-extensions", "--disable-features=Translate", "--force_high_performance_gpu"}
	if base, err := os.UserCacheDir(); err == nil {
		args = append(args, "--user-data-dir="+filepath.Join(base, "rali bravo"))
	}
	if n := os.Getenv("RALI_NAVEGADOR"); n != "" {
		return exec.Command(n, args...).Start()
	}
	for _, n := range navegadores() {
		if _, err := os.Stat(n); err == nil && exec.Command(n, args...).Start() == nil {
			return nil
		}
	}
	return padrao(url)
}

func main() {
	jogo, _ := fs.Sub(dentro, "jogo")
	var l net.Listener
	var url string
	for _, porta := range portas {
		var err error
		url = fmt.Sprintf("http://127.0.0.1:%d/", porta)
		if l, err = net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", porta)); err == nil {
			break
		}
		if jaAberto(url) {
			janela(url)
			return
		}
	}
	if l == nil {
		avisa("o rali bravo não conseguiu abrir. reinicie o computador e tente de novo.")
		return
	}
	p := &presenca{desde: time.Now(), limite: 3 * time.Minute} // tempo para o navegador abrir pela primeira vez
	go http.Serve(l, servidor(jogo, p))
	if janela(url) != nil {
		avisa("não achei um navegador para abrir o jogo. instale o chrome ou o edge e tente de novo.")
		return
	}
	for !p.acabou() {
		time.Sleep(500 * time.Millisecond)
	}
}

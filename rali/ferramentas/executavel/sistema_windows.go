package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

func navegadores() (todos []string) {
	for _, n := range []string{`Google\Chrome\Application\chrome.exe`, `Microsoft\Edge\Application\msedge.exe`, `BraveSoftware\Brave-Browser\Application\brave.exe`} {
		for _, v := range []string{"ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "LocalAppData"} {
			if base := os.Getenv(v); base != "" {
				todos = append(todos, filepath.Join(base, n))
			}
		}
	}
	return
}

func padrao(url string) error {
	return exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
}

func avisa(texto string) {
	t, _ := syscall.UTF16PtrFromString(texto)
	n, _ := syscall.UTF16PtrFromString("rali bravo")
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(n)), 0x30)
}

//go:build !windows

package main

import (
	"fmt"
	"os/exec"
)

// só para testar no linux.
func navegadores() []string { return []string{"/usr/bin/google-chrome", "/usr/bin/chromium"} }

func padrao(url string) error { return exec.Command("xdg-open", url).Start() }

func avisa(texto string) { fmt.Println(texto) }

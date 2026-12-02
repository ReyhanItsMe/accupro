//go:build tools

// Keep the binding generator's module dependency in go.mod after go mod tidy.
// gomobile invokes gobind as a subprocess; without this import, module-aware
// gobind cannot resolve golang.org/x/mobile/bind from this backend module.
// This file is not part of the Android or development backend binaries.
package mobile

import _ "golang.org/x/mobile/bind"

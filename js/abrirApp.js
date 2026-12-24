// Abrir una app de Windows por su enlace propio (simonbiometrico:…) y adivinar si se abrió. 20DIC2026.
//
// El navegador no dice si el enlace tiene programa: si no lo tiene, no pasa nada. La señal que queda es que,
// cuando el programa se abre (o el navegador pregunta «¿Abrir SIMON Biométrico?»), esta ventana pierde el
// foco. Sin foco perdido en `ms` → probablemente no está instalada. Es una pista, no una certeza: por eso la
// pantalla ofrece la descarga como sugerencia, sin descargar sola. Lo usa AbrirBiometrico.razor.
window.simonAbrirApp = function (url, ms) {
    return new Promise(function (resolver) {
        var salio = false;
        function alPerder() { salio = true; }
        function alOcultar() { if (document.hidden) salio = true; }
        window.addEventListener('blur', alPerder);
        document.addEventListener('visibilitychange', alOcultar);

        // Un iframe oculto: si el esquema no tiene programa, la página no navega a una de error.
        var f = document.createElement('iframe');
        f.style.display = 'none';
        f.src = url;
        document.body.appendChild(f);

        setTimeout(function () {
            window.removeEventListener('blur', alPerder);
            document.removeEventListener('visibilitychange', alOcultar);
            f.remove();
            resolver(salio || !document.hasFocus());
        }, ms || 2500);
    });
};

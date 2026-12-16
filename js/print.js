window.simonPrint = window.simonPrint || {};

// Abre el contenido del elemento en una ventana nueva e imprime.
// Usa inline styles del div #reporte-pago-print para evitar dependencias de CSS.
//
// `orientacion` es opcional y vale 'landscape' para las tablas anchas (el
// detalle de comisiones no entra en vertical). Omitirlo deja el comportamiento
// de siempre: vertical, que es lo que esperan los comprobantes de cobranza.
//
// Si el navegador bloquea la ventana emergente (window.open devuelve null: el
// bloqueador de popups, o el navegador integrado de la app de escritorio), se
// imprime desde un iframe oculto en la misma pagina, con el mismo HTML. Antes
// la funcion terminaba en silencio y el boton parecia no hacer nada (27OCT2026,
// comprobante de retencion de IVA de Compras). Si tampoco asi se puede, avisa.
window.simonPrint.printReporte = function (elementId, titulo, orientacion) {
    var el = document.getElementById(elementId);
    if (!el) return;
    var tituloDoc = (titulo && String(titulo).trim()) || 'Comprobante de Pago - SIMON 360';
    var horizontal = String(orientacion || '').toLowerCase() === 'landscape';
    var html = '<!DOCTYPE html><html><head>'
        + '<meta charset="utf-8">'
        + '<title>' + tituloDoc + '</title>'
        + '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" crossorigin="anonymous">'
        + '<style>'
        + (horizontal ? '@page{size:landscape;margin:8mm 10mm}' : '@page{margin:10mm 15mm}')
        + 'body{font-family:Arial,sans-serif;margin:0;padding:0;}'
        + 'img{max-width:100%;height:auto;}'
        // Todo el comprobante debe caber en UNA pagina: no partir filas ni bloques
        // (imagen, documentos aplicados, pie) entre paginas.
        + 'tr{page-break-inside:avoid}'
        // Los reportes de varias hojas repiten el encabezado de la tabla en cada
        // una; sin esto la segunda pagina del detalle son numeros sin titulo.
        + 'thead{display:table-header-group}'
        + '.salto-pagina{page-break-before:always}'
        + '@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}'
        + '</style>'
        + '</head><body>'
        + el.innerHTML
        + '</body></html>';

    var win = window.open('', '_blank', 'width=900,height=700,scrollbars=yes');
    var marco = null;
    if (!win) {
        try {
            marco = document.createElement('iframe');
            marco.setAttribute('aria-hidden', 'true');
            marco.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
            document.body.appendChild(marco);
            win = marco.contentWindow;
        } catch (e) {
            win = null;
        }
        if (!win) {
            alert('No se pudo abrir la impresión. Permita las ventanas emergentes para este sitio e intente de nuevo.');
            return;
        }
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    if (!marco) win.focus();

    // Esperar a que las imagenes del comprobante terminen de cargar antes de
    // imprimir (una URL externa puede tardar mas que un delay fijo); tope 6s.
    var imgs = Array.from(win.document.images).filter(function (img) { return !img.complete; });
    var printed = false;
    function doPrint() {
        if (printed) return;
        printed = true;
        try {
            win.focus();
            win.print();
        } catch (e) {
            alert('No se pudo imprimir: ' + (e && e.message ? e.message : e));
        }
        // El iframe se retira despues: print() bloquea hasta cerrar el dialogo,
        // pero algunos navegadores vuelven antes; un minuto alcanza.
        if (marco) setTimeout(function () { if (marco.parentNode) marco.parentNode.removeChild(marco); }, 60000);
    }
    if (imgs.length === 0) {
        setTimeout(doPrint, 400);
    } else {
        var pendientes = imgs.length;
        imgs.forEach(function (img) {
            function listo() { if (--pendientes <= 0) setTimeout(doPrint, 200); }
            img.addEventListener('load', listo);
            img.addEventListener('error', listo);
        });
        setTimeout(doPrint, 6000); // tope de seguridad
    }
};

// Imprime UN elemento de la pantalla, con los estilos de la app (Tailwind).
//
// window.print() con "body * { visibility:hidden }" oculta el resto de la
// pantalla pero NO le quita el lugar: el filtro, el menu y la tabla en
// pantalla siguen ocupando alto y el PDF sale con una o mas hojas en blanco
// de mas (Listado de validacion por tablon de Don Nacho, 18NOV2026: un
// reporte de media hoja salia en 2). Aca el elemento va solo, en un iframe,
// asi que el PDF tiene exactamente lo que mide el reporte.
//
// A diferencia de printReporte, copia las hojas de estilo de la pagina: los
// reportes armados con clases de Tailwind se ven igual que en pantalla, con
// sus variantes print:. Sale siempre en modo claro (el iframe no tiene la
// clase "dark").
//
// `ajustarAncho` (opcional, true): si el reporte mide mas que el ancho util de
// la hoja, se reduce (zoom) hasta que entre, en vez de salir cortado a la
// derecha (Resumen arrime nucleo de Don Nacho, 11DIC2026). El ancho util se
// mide con Carta, la hoja mas angosta de las dos que se usan: en A4 sobra
// margen. Sin el parametro, todo queda como siempre.
// unaHoja (16DIC2026, Resumen de produccion: "trata de que salga en una misma
// hoja"): ademas del ancho, achica hasta que el alto entre en UNA hoja. Va con
// ajustarAncho (es el que mide). Opcional: los demas llamados no cambian.
window.simonPrint.imprimirElemento = function (elementId, titulo, orientacion, ajustarAncho, unaHoja) {
    var el = document.getElementById(elementId);
    if (!el) return;

    // iPhone/iPad: el iframe no sirve. Safari de iOS no imprime un iframe
    // oculto, y ademas el print() sale despues de esperar estilos e imagenes,
    // fuera del toque del usuario, y lo descarta sin avisar: el boton "no
    // hacia nada" (Resumen arrime nucleo, 23NOV2026; en la PC si andaba).
    // Ahi se imprime la pagina, al instante: las paginas que usan esta funcion
    // traen sus reglas @media print que dejan solo el reporte y esconden
    // .no-imprimir. Puede sobrar alguna hoja en blanco, pero sale.
    var esIos = /iPad|iPhone|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPad con iPadOS
    if (esIos) {
        try { window.print(); }
        catch (e) { alert('No se pudo imprimir: ' + (e && e.message ? e.message : e)); }
        return;
    }

    var horizontal = String(orientacion || '').toLowerCase() === 'landscape';
    // Las hojas propias van COPIADAS (su texto), no como <link>. El iframe no
    // lo controla el service worker, asi que un <link> va al servidor cada vez
    // (no-cache, sin etag): con la senal de la finca tardaba mas que el tope de
    // 6 s, o no llegaba, y el PDF salia sin Tailwind -Times, logo gigante, sin
    // bordes- (Resumen arrime nucleo de Don Nacho, 22NOV2026). Copiando el
    // texto, el estilo es el mismo que ya esta en pantalla y no hace falta red.
    // Las de un CDN no dejan leer sus reglas (CORS): esas siguen como <link>.
    var estilos = Array.from(document.styleSheets)
        .map(function (hoja) {
            if (hoja.disabled) return '';
            var media = hoja.media && hoja.media.mediaText ? ' media="' + hoja.media.mediaText + '"' : '';
            try {
                var reglas = Array.from(hoja.cssRules).map(function (r) {
                    var t = r.cssText;
                    // Con ajustarAncho se mide el reporte en el marco ANTES de
                    // imprimir, y ahi el medio es "screen": las variantes
                    // print: de Tailwind no valdrian y la medida saldria de mas.
                    // Este marco solo existe para imprimir: que valgan siempre.
                    if (ajustarAncho && /^@media print\s*\{/i.test(t)) t = t.replace(/^@media print/i, '@media all');
                    return t;
                }).join('\n');
                return '<style' + media + '>' + reglas + '</style>';
            } catch (e) {
                return hoja.href ? '<link rel="stylesheet" href="' + hoja.href + '"' + media + '>' : '';
            }
        }).join('');

    var html = '<!DOCTYPE html><html><head><meta charset="utf-8">'
        + '<title>' + ((titulo && String(titulo).trim()) || 'SIMON 360') + '</title>'
        + estilos
        + '<style>'
        + '@page{size:' + (horizontal ? 'landscape' : 'portrait') + ';margin:8mm}'
        + 'html,body{margin:0;padding:0;background:#fff;}'
        // Anula las reglas de impresion de la pagina (visibility/position):
        // aca no hay nada que esconder.
        + '#' + elementId + ',#' + elementId + ' *{visibility:visible!important}'
        + '#' + elementId + '{position:static!important;border:0!important;box-shadow:none!important;margin:0!important}'
        + 'tr{page-break-inside:avoid}thead{display:table-header-group}'
        + '.no-imprimir{display:none!important}'
        + '.salto-pagina{page-break-before:always}'
        + 'body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}'
        + '</style></head><body>'
        + el.outerHTML
        + '</body></html>';

    // Ancho util de Carta menos los 8 mm de margen por lado, en px CSS (96/in):
    // horizontal 279,4-16 = 263,4 mm; vertical 215,9-16 = 199,9 mm.
    var anchoUtil = horizontal ? 995 : 755;

    var marco = document.createElement('iframe');
    marco.setAttribute('aria-hidden', 'true');
    // Para medir hace falta que el marco tenga el ancho de la hoja; con 0 px
    // todo "desborda". Se deja fuera de la pantalla, igual de invisible.
    marco.style.cssText = ajustarAncho
        ? 'position:fixed;left:-20000px;top:0;width:' + anchoUtil + 'px;height:600px;border:0;visibility:hidden;'
        : 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(marco);
    var win = marco.contentWindow;
    win.document.open();
    win.document.write(html);
    win.document.close();

    var impreso = false;
    function imprimir() {
        if (impreso) return;
        impreso = true;
        if (ajustarAncho) {
            try {
                var doc = win.document;
                var ancho = Math.max(doc.documentElement.scrollWidth, doc.body.scrollWidth);
                var zoom = ancho > anchoUtil ? anchoUtil / ancho : 1;
                if (unaHoja) {
                    // Alto util de Carta menos los margenes, con 2% de holgura
                    // para que el redondeo del navegador no mande una linea a
                    // la hoja 2. Se mide sin zoom: el alto crece con el ancho.
                    var altoUtil = (horizontal ? 755 : 995) * 0.98;
                    var alto = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight);
                    if (alto * zoom > altoUtil) zoom = altoUtil / alto;
                }
                if (zoom < 1) {
                    doc.documentElement.style.zoom = zoom.toFixed(3);
                }
            } catch (e) { /* si no se puede medir, sale como siempre */ }
        }
        try { win.focus(); win.print(); }
        catch (e) { alert('No se pudo imprimir: ' + (e && e.message ? e.message : e)); }
        setTimeout(function () { if (marco.parentNode) marco.parentNode.removeChild(marco); }, 60000);
    }

    // Esperar las hojas de estilo y las imagenes (el logo); tope 6 s.
    var pendientes = Array.from(win.document.querySelectorAll('link[rel="stylesheet"], img'))
        .filter(function (n) { return n.tagName === 'LINK' ? !n.sheet : !n.complete; });
    if (pendientes.length === 0) { setTimeout(imprimir, 300); return; }
    var faltan = pendientes.length;
    pendientes.forEach(function (n) {
        function listo() { if (--faltan <= 0) setTimeout(imprimir, 200); }
        n.addEventListener('load', listo);
        n.addEventListener('error', listo);
    });
    setTimeout(imprimir, 6000);
};

// Comparte la imagen del comprobante usando el panel nativo del SO (Web Share API).
// En móvil (Android/iOS) abre el selector del sistema: el usuario elige WhatsApp y
// la imagen llega como foto en la conversación.
// En escritorio donde no hay Web Share con archivos, abre WhatsApp web con texto + URL.
window.simonPrint.compartirImagenWA = async function (imageUrl, texto, token) {
    // Intenta Web Share API con archivo (funciona en móvil)
    if (imageUrl && typeof navigator.share === 'function') {
        try {
            var fetchOpts = {};
            if (token) fetchOpts.headers = { 'Authorization': 'Bearer ' + token };

            var resp = await fetch(imageUrl, fetchOpts);
            if (resp.ok) {
                var blob = await resp.blob();
                var ext = (blob.type.split('/')[1] || 'jpg').split('+')[0];
                var file = new File([blob], 'comprobante.' + ext, { type: blob.type });

                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    await navigator.share({
                        files: [file],
                        title: 'Comprobante de Pago - SIMON 360',
                        text: texto
                    });
                    return;
                }
            }
        } catch (e) {
            console.warn('[simonPrint] compartirImagenWA - Web Share falló, usando fallback:', e);
        }
    }

    // Fallback para escritorio o sin imagen: WA web con texto + URL de imagen
    var msg = texto + (imageUrl ? '\n\n' + imageUrl : '');
    window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
};

// Abre WhatsApp (web o app) solo con texto (sin imagen).
window.simonPrint.compartirWhatsApp = function (texto) {
    window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
};

// Abre Gmail compose con asunto y cuerpo del comprobante.
window.simonPrint.compartirGmail = function (asunto, cuerpo) {
    window.open(
        'https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent(asunto) +
        '&body=' + encodeURIComponent(cuerpo),
        '_blank'
    );
};

// Captura el elemento indicado como imagen usando html2canvas y lo comparte
// con el selector nativo del sistema (Web Share API).
// En móvil: el usuario elige WhatsApp, Telegram, etc. desde el sheet del SO.
// En escritorio sin Web Share: cae a WhatsApp web con el texto.
window.simonPrint.compartirReporteNativo = async function (elementId, texto) {
    var el = document.getElementById(elementId);
    var blob = null;

    // Generar imagen del reporte si existe el elemento
    if (el) {
        try {
            if (typeof html2canvas === 'undefined') {
                await new Promise(function (resolve, reject) {
                    var s = document.createElement('script');
                    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
                    s.onload = resolve;
                    s.onerror = reject;
                    document.head.appendChild(s);
                });
            }

            // Ocultar imágenes externas y su contenedor antes de capturar
            // (CORS en el servidor de imágenes impide que html2canvas las lea)
            var hiddenEls = [];
            el.querySelectorAll('img').forEach(function (img) {
                if (img.src && !img.src.startsWith('data:')) {
                    var container = img.closest('div') || img.parentElement;
                    if (container && container !== el) {
                        container.style.display = 'none';
                        hiddenEls.push(container);
                    } else {
                        img.style.display = 'none';
                        hiddenEls.push(img);
                    }
                }
            });

            var canvas = await html2canvas(el, {
                scale: 2,
                useCORS: false,
                allowTaint: false,
                backgroundColor: '#ffffff',
                logging: false
            });

            // Restaurar visibilidad
            hiddenEls.forEach(function (node) { node.style.display = ''; });

            blob = await new Promise(function (resolve) {
                canvas.toBlob(resolve, 'image/png');
            });
        } catch (e) {
            if (e.name === 'AbortError') return;
            console.warn('[simonPrint] Error generando imagen:', e);
        }
    }

    // Intentar compartir con imagen via native share (móvil)
    if (blob && typeof navigator.share === 'function') {
        try {
            var file = new File([blob], 'comprobante-simon360.png', { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    files: [file],
                    title: 'Comprobante SIMON 360',
                    text: texto
                });
                return;
            }
        } catch (e) {
            if (e.name === 'AbortError') return;
            console.warn('[simonPrint] Native share falló:', e);
        }
    }

    // Fallback: descargar imagen + abrir WhatsApp con el texto
    if (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'comprobante-simon360.png';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
};

// Descarga una imagen usando fetch (con token de localStorage) y la devuelve como data-URI base64.
// Esto permite mostrar imágenes protegidas por autenticación dentro de tags <img>.
window.simonPrint.fetchImageAsBase64 = async function (url) {
    try {
        var tokenEnc = localStorage.getItem('authToken');
        var headers = {};
        if (tokenEnc) {
            try {
                var token = await window.cryptoInterop.decryptData(tokenEnc);
                if (token) headers['Authorization'] = 'Bearer ' + token;
            } catch (e) { }
        }
        var resp = await fetch(url, { headers: headers });
        if (!resp.ok) return null;
        var blob = await resp.blob();
        return await new Promise(function (resolve) {
            var reader = new FileReader();
            reader.onloadend = function () { resolve(reader.result); };
            reader.readAsDataURL(blob);
        });
    } catch (e) {
        console.warn('[simonPrint] fetchImageAsBase64 falló:', e);
        return null;
    }
};

window.simonPrint.openUrls = function (urls) {
    if (!Array.isArray(urls) || urls.length === 0) {
        return false;
    }

    for (var i = 0; i < urls.length; i++) {
        var win = window.open(urls[i], "_blank");
        if (!win) {
            return false;
        }
    }

    return true;
};

window.simonPrint.printAndClose = function (delayMs) {
    var initialDelay = typeof delayMs === "number" ? delayMs : 800;
    var maxWaitMs = 12000; // máximo 12 segundos esperando iframes

    function doPrint() {
        try { window.focus(); window.print(); } catch (e) { }
        setTimeout(function () {
            try { window.close(); } catch (e) { }
        }, 600);
    }

    setTimeout(function () {
        var iframes = Array.from(document.querySelectorAll('iframe'));
        if (iframes.length === 0) {
            doPrint();
            return;
        }

        var loaded = 0;
        var total = iframes.length;
        var done = false;

        var fallback = setTimeout(function () {
            if (!done) { done = true; doPrint(); }
        }, maxWaitMs);

        iframes.forEach(function (iframe) {
            // Si ya cargó (readyState complete dentro del iframe)
            try {
                if (iframe.contentDocument && iframe.contentDocument.readyState === 'complete') {
                    loaded++;
                    if (loaded >= total && !done) {
                        done = true;
                        clearTimeout(fallback);
                        setTimeout(doPrint, 400);
                    }
                    return;
                }
            } catch (e) { }

            iframe.addEventListener('load', function () {
                loaded++;
                if (loaded >= total && !done) {
                    done = true;
                    clearTimeout(fallback);
                    setTimeout(doPrint, 400); // pequeño buffer tras la última carga
                }
            });
        });
    }, initialDelay);
};

// ============================================================================
//  WHATSAPP CON EL RESUMEN DE LA ORDEN EN PDF
//
//  Del modulo de Cobranza se toma el CAMINO: Web Share API para pasarle el
//  archivo al panel del sistema en el telefono, y wa.me como respaldo en
//  escritorio. Lo que NO se toma es la tecnica de armar el archivo.
//
//  🚨 EL PDF SE DIBUJA, NO SE FOTOGRAFIA.
//     Cobranza captura el comprobante con html2canvas y mete esa imagen en el
//     archivo. Sirve para un comprobante de media pagina, pero para el resumen
//     de una orden es un mal negocio:
//       · pesa 10 veces mas, y esto viaja por WhatsApp con datos moviles;
//       · no se puede seleccionar, copiar ni buscar dentro;
//       · al hacer zoom se pixela, y el proveedor lo abre en un telefono;
//       · lo que se ve depende del tema y del ancho de la pantalla desde la
//         que se genero.
//     Dibujado con las primitivas de jsPDF el texto es texto: pesa unos pocos
//     KB, se copia, se busca y se imprime nitido.
//
//  ⚠️ La fuente base de jsPDF maneja Latin-1: las tildes y la ñ salen bien,
//     pero la raya larga y las comillas tipograficas no. Por eso _ascii()
//     las cambia antes de escribir; sin eso aparecen caracteres raros.
// ============================================================================

// Carga una libreria por CDN una sola vez.
window.simonPrint._cargarScript = function (url) {
    return new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = url;
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
    });
};

// Arma la URL de WhatsApp. Sin telefono abre el selector de contactos, que es
// lo que hace Cobranza: el usuario elige a quien mandarselo.
window.simonPrint.urlWhatsApp = function (telefono, texto) {
    return 'https://wa.me/' + (telefono || '') + '?text=' + encodeURIComponent(texto || '');
};

// Abre WhatsApp (app o web) con el texto ya escrito.
window.simonPrint.abrirWhatsApp = function (telefono, texto) {
    window.open(window.simonPrint.urlWhatsApp(telefono, texto), '_blank');
    return true;
};

// Lo que la fuente base de jsPDF no sabe escribir.
window.simonPrint._ascii = function (t) {
    if (t === null || t === undefined) return '';
    return String(t)
        .replace(/[\u2014\u2013]/g, '-')      // rayas larga y media
        .replace(/[\u2018\u2019]/g, "'")      // comillas simples curvas
        .replace(/[\u201C\u201D]/g, '"')      // comillas dobles curvas
        .replace(/\u2026/g, '...')
        .replace(/[\u2022\u25B6\u25BA]/g, '>')
        .replace(/\u00A0/g, ' ');
};

// Dibuja el PDF a partir de los DATOS, no del HTML. Devuelve el Blob.
//
// Forma de `datos` (todo opcional salvo titulo):
//   { titulo, subtitulo, emitido,
//     campos:    [{ etiqueta, valor }],
//     mensaje:   "texto libre",
//     secciones: [{ titulo, columnas: [{ t, w, a }], filas: [[..]], resaltada }],
//     pie }
//   w = ancho en mm · a = 'l' | 'r' · resaltada = indice de fila a marcar
window.simonPrint.pdfResumen = async function (datos) {
    if (!datos) return null;

    try {
        if (typeof window.jspdf === 'undefined') {
            await window.simonPrint._cargarScript(
                'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
        }

        var A   = window.simonPrint._ascii;
        var doc = new window.jspdf.jsPDF('p', 'mm', 'a4');

        var anchoPag = doc.internal.pageSize.getWidth();
        var altoPag  = doc.internal.pageSize.getHeight();
        var margen   = 14;
        var util     = anchoPag - margen * 2;
        var y        = margen;

        function salto(alto) {
            if (y + alto <= altoPag - margen) return false;
            doc.addPage();
            y = margen;
            return true;
        }

        function linea(color) {
            doc.setDrawColor(color[0], color[1], color[2]);
            doc.line(margen, y, anchoPag - margen, y);
        }

        // ── Cabecera ────────────────────────────────────────────────────
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(120, 120, 120);
        doc.text(A(datos.subtitulo || 'SIMON 360'), margen, y);
        if (datos.emitido) {
            doc.text(A(datos.emitido), anchoPag - margen, y, { align: 'right' });
        }
        y += 6;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.setTextColor(30, 58, 138);
        doc.text(A(datos.titulo || ''), margen, y);
        y += 3;

        doc.setLineWidth(0.6);
        linea([29, 78, 216]);
        doc.setLineWidth(0.2);
        y += 6;

        // ── Campos ──────────────────────────────────────────────────────
        doc.setFontSize(10);
        (datos.campos || []).forEach(function (c) {
            if (!c || !c.valor) return;

            var valor = doc.splitTextToSize(A(c.valor), util - 32);
            salto(valor.length * 5 + 2);

            doc.setFont('helvetica', 'normal');
            doc.setTextColor(110, 110, 110);
            doc.text(A(c.etiqueta), margen, y);

            doc.setFont('helvetica', c.fuerte ? 'bold' : 'normal');
            doc.setTextColor(20, 20, 20);
            doc.text(valor, margen + 32, y);

            y += valor.length * 5;
        });

        // ── Mensaje ─────────────────────────────────────────────────────
        if (datos.mensaje) {
            y += 3;
            var msg = doc.splitTextToSize(A(datos.mensaje), util - 8);
            var altoCaja = msg.length * 5 + 6;
            salto(altoCaja + 4);

            doc.setFillColor(239, 246, 255);
            doc.rect(margen, y - 1, util, altoCaja, 'F');
            doc.setFillColor(29, 78, 216);
            doc.rect(margen, y - 1, 1.2, altoCaja, 'F');

            doc.setFont('helvetica', 'normal');
            doc.setTextColor(20, 20, 20);
            doc.text(msg, margen + 4, y + 4);
            y += altoCaja + 4;
        }

        // ── Secciones con tabla ─────────────────────────────────────────
        (datos.secciones || []).forEach(function (sec) {
            if (!sec || !sec.filas || sec.filas.length === 0) return;

            var cols = sec.columnas || [];

            function cabecera() {
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8);
                doc.setTextColor(90, 90, 90);
                doc.text(A(sec.titulo || '').toUpperCase(), margen, y);
                y += 3;

                doc.setFillColor(243, 244, 246);
                doc.rect(margen, y, util, 6, 'F');

                doc.setFontSize(9);
                doc.setTextColor(55, 65, 81);
                var x = margen;
                cols.forEach(function (c) {
                    var xx = c.a === 'r' ? x + c.w - 2 : x + 2;
                    doc.text(A(c.t), xx, y + 4, { align: c.a === 'r' ? 'right' : 'left' });
                    x += c.w;
                });
                y += 6;
            }

            y += 4;
            salto(24);
            cabecera();

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);

            sec.filas.forEach(function (fila, idx) {
                // Cuanto ocupa la fila: la celda que mas renglones necesite.
                var celdas = fila.map(function (v, i) {
                    return doc.splitTextToSize(A(v), (cols[i] ? cols[i].w : 40) - 4);
                });
                var renglones = Math.max.apply(null, celdas.map(function (c) { return c.length; }));
                var alto = renglones * 4.4 + 2.5;

                if (salto(alto)) cabecera();

                if (idx === sec.resaltada) {
                    doc.setFillColor(254, 249, 195);
                    doc.rect(margen, y, util, alto, 'F');
                }

                var x = margen;
                celdas.forEach(function (c, i) {
                    var col = cols[i] || { w: 40, a: 'l' };
                    var xx  = col.a === 'r' ? x + col.w - 2 : x + 2;
                    doc.setTextColor(20, 20, 20);
                    doc.text(c, xx, y + 4, { align: col.a === 'r' ? 'right' : 'left' });
                    x += col.w;
                });

                y += alto;
                doc.setDrawColor(229, 231, 235);
                doc.line(margen, y, anchoPag - margen, y);
            });
        });

        // ── Pie, en todas las paginas ───────────────────────────────────
        var paginas = doc.internal.getNumberOfPages();
        for (var i = 1; i <= paginas; i++) {
            doc.setPage(i);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(150, 150, 150);
            doc.text(A(datos.pie || ''), margen, altoPag - 8);
            doc.text(i + ' / ' + paginas, anchoPag - margen, altoPag - 8, { align: 'right' });
        }

        return doc.output('blob');
    } catch (e) {
        console.warn('[simonPrint] No se pudo armar el PDF del resumen:', e);
        return null;
    }
};

window.simonPrint._descargarBlob = function (blob, nombre) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
};

// Descarga el PDF, sin abrir WhatsApp.
window.simonPrint.descargarPdfResumen = async function (datos, nombreArchivo) {
    var blob = await window.simonPrint.pdfResumen(datos);
    if (!blob) return 'No se pudo armar el PDF.';

    window.simonPrint._descargarBlob(blob, (nombreArchivo || 'resumen') + '.pdf');
    return 'PDF descargado.';
};

// Arma el PDF y lo comparte por WhatsApp.
//
// Devuelve una frase de lo que REALMENTE paso, para que quede en la bitacora:
// no es lo mismo "se compartio por el panel del sistema" que "se descargo el
// PDF y se abrio la conversacion". La evidencia tiene que distinguirlo.
window.simonPrint.compartirPdfWhatsApp = async function (datos, nombreArchivo, texto, telefono) {
    var blob = await window.simonPrint.pdfResumen(datos);

    // Telefono: el panel del sistema, con el PDF adjunto.
    if (blob && typeof navigator.share === 'function') {
        try {
            var file = new File([blob], (nombreArchivo || 'resumen') + '.pdf',
                                { type: 'application/pdf' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    files: [file],
                    title: nombreArchivo || 'SIMON 360',
                    text: texto
                });
                return 'Compartido con el panel del sistema, con el PDF adjunto.';
            }
        } catch (e) {
            // El usuario cerro el panel: no es un error y no hay que insistir
            // abriendo WhatsApp por su cuenta.
            if (e.name === 'AbortError') return 'El usuario cancelo el envio.';
            console.warn('[simonPrint] Web Share fallo, se usa el respaldo:', e);
        }
    }

    // Escritorio: se descarga el PDF y se abre la conversacion con el texto.
    var mensaje;
    if (blob) {
        window.simonPrint._descargarBlob(blob, (nombreArchivo || 'resumen') + '.pdf');
        mensaje = 'PDF descargado y WhatsApp abierto: falta adjuntarlo en la conversacion.';
    } else {
        mensaje = 'WhatsApp abierto con el mensaje. No se pudo armar el PDF.';
    }

    window.open(window.simonPrint.urlWhatsApp(telefono, texto), '_blank');
    return mensaje;
};


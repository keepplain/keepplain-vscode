// The HTML frame of every KeepPlain webview: a strict Content-Security-Policy (no network, scripts only from the
// extension's media folder with a nonce), the theme's colours, and the view's own script and styles.
'use strict';

const vscode = require('vscode');
const { randomBytes } = require('node:crypto');

function webviewHtml(webview, extensionUri, { script, styles = [], title, body = '<main id="app"></main>' }) {
    const nonce = randomBytes(16).toString('base64');
    const uri = (file) => webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', file));
    const csp = [`default-src 'none'`, `img-src ${webview.cspSource} data:`, `style-src ${webview.cspSource} 'unsafe-inline'`, `script-src 'nonce-${nonce}' ${webview.cspSource}`, `font-src ${webview.cspSource}`].join('; ');

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="${uri('base.css')}">
${styles.map((s) => `<link rel="stylesheet" href="${uri(s)}">`).join('\n')}
</head>
<body>
${body}
<script nonce="${nonce}" type="module" src="${uri(script)}"></script>
</body>
</html>`;
}

module.exports = { webviewHtml };

# Tiny static server for The Last Flame. Python's default server can serve .js as text/plain on Windows,
# which browsers reject for ES modules, so the MIME types are set explicitly here.
import http.server, socketserver, sys
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('', port), H) as s:
    print(f'The Last Flame: http://localhost:{port}/'); s.serve_forever()

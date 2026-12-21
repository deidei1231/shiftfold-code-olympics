import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const source = new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/index.html', ['index.html','text/html; charset=utf-8']],
  ['/timeline.mjs', ['timeline.mjs','text/javascript; charset=utf-8']],
  ['/web/app.mjs', ['web/app.mjs','text/javascript; charset=utf-8']],
  ['/web/styles.css', ['web/styles.css','text/css; charset=utf-8']]
]);
const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be 0–65535.');
const server = createServer(async (req,res) => {
  const item = source.get(req.url?.split('?')[0]);
  const method = req.method;
  if (method !== 'GET' && method !== 'HEAD') { res.writeHead(405,{Allow:'GET, HEAD'}).end(); return; }
  if (!item) {res.writeHead(404).end('Not found'); return;}
  try {
    const body = await readFile(new URL(item[0],import.meta.url));
    res.writeHead(200,{'Content-Type':item[1],'X-Content-Type-Options':'nosniff'});
    res.end(method === 'HEAD' ? undefined : body);
  } catch {res.writeHead(500).end('Could not read demo file');}
});
server.listen(port,'127.0.0.1',() => console.log('ShiftFold: http://127.0.0.1:' + server.address().port));

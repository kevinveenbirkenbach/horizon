import {once} from "node:events";
import {createServer} from "node:https";
import {UPSTREAM_PORT} from "./settings.mjs";

export const TILE = Buffer.from("89504e470d0a1a0a", "hex");

export const tileWith = (headers) => ({status: 200, headers: {"Content-Type": "image/png", ...headers}, body: TILE});

export const failure = (status) => ({status, headers: {"Content-Type": "text/html"}, body: "failure"});

export const hangUp = {status: 0};

const respond = ({status, headers, body}, response) => {
  if (!status) {
    response.destroy();
    return;
  }
  response.statusCode = status;
  response.setHeaders(new Map(Object.entries(headers)));
  if (body && !response.hasHeader("Transfer-Encoding")) {
    response.setHeader("Content-Length", Buffer.byteLength(body));
  }
  response.end(body);
};

export const startUpstream = async (certificate) => {
  const upstream = {requests: [], answer: () => tileWith({})};
  const server = createServer(certificate, (request, response) => {
    const seen = {host: request.headers.host, method: request.method, url: request.url, headers: request.headers};
    upstream.requests.push(seen);
    respond(upstream.answer(seen), response);
  });
  server.listen(UPSTREAM_PORT, "127.0.0.1");
  await once(server, "listening");
  return Object.assign(upstream, {
    asked: (path) => upstream.requests.filter(({url}) => url.endsWith(path.replace(/^\/(elevation|map)/, ""))),
    present: (other) => server.setSecureContext(other),
    stop: () => {
      server.close();
      server.closeAllConnections();
    },
  });
};

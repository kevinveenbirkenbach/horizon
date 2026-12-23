import {request} from "node:https";
import {FRONT_PORTS, MAX_COLUMN, TILE_ZOOM} from "./settings.mjs";

const counted = () => {
  let number = 0;
  return () => (number += 1);
};

const nextVisitor = counted();
const nextTile = counted();

export const newVisitor = () => {
  const number = nextVisitor();
  return `127.77.${number >> 8}.${number & 255}`;
};

export const reader = () => ({from: newVisitor(), method: "GET"});

export const newTile = (layer) => {
  const number = nextTile();
  return `/${layer}/${TILE_ZOOM}/${number % MAX_COLUMN}/${Math.floor(number / MAX_COLUMN)}.png`;
};

export const visit = (front, from, {body, headers, ...asked}) =>
  new Promise((resolve, reject) => {
    const connection = {host: from.includes(":") ? "::1" : "127.0.0.1", port: FRONT_PORTS[443], servername: front.host, ca: front.ca, localAddress: from, agent: false};
    const sent = request({...connection, ...asked, headers: {Host: front.host, ...headers}}, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("error", reject);
      response.on("end", () => resolve({status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks)}));
    });
    sent.on("error", reject);
    sent.end(body);
  });

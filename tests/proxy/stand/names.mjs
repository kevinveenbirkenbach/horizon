import {createSocket} from "node:dgram";
import {once} from "node:events";
import {NAMES_PORT} from "./settings.mjs";

const HEADER_BYTES = 12;
const TYPE_AND_CLASS_BYTES = 4;
const ONE_ANSWER = [0x81, 0x80, 0, 1, 0, 1, 0, 0, 0, 0];
const LOOPBACK_FOR_A_MINUTE = [0xc0, HEADER_BYTES, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 127, 0, 0, 1];

const question = (query) =>
  query.subarray(HEADER_BYTES, query.indexOf(0, HEADER_BYTES) + 1 + TYPE_AND_CLASS_BYTES);

export const startNames = async () => {
  const socket = createSocket("udp4");
  socket.on("message", (query, {port, address}) => {
    const answer = [query.subarray(0, 2), Buffer.from(ONE_ANSWER), question(query), Buffer.from(LOOPBACK_FOR_A_MINUTE)];
    socket.send(Buffer.concat(answer), port, address);
  });
  socket.bind(NAMES_PORT, "127.0.0.1");
  await once(socket, "listening");
  return {stop: () => socket.close()};
};

const BALL = 6371000;
const BENDING = 0.13;
const EYE_LEVEL = 2;
const FAR = 25000;
const FULL_TURN = 2 * Math.PI;

const radians = (degrees) => (degrees * FULL_TURN) / 360;
const degrees = (angle) => (angle * 360) / FULL_TURN;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const blend = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];

export function pointAt(latitude, longitude) {
  const ring = Math.cos(radians(latitude));
  return [ring * Math.cos(radians(longitude)), ring * Math.sin(radians(longitude)), Math.sin(radians(latitude))];
}

export function placeOf([x, y, z]) {
  return {latitude: degrees(Math.atan2(z, Math.hypot(x, y))), longitude: degrees(Math.atan2(y, x))};
}

function compass(longitude, up) {
  const east = [-Math.sin(radians(longitude)), Math.cos(radians(longitude)), 0];
  const north = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]];
  return {east, north};
}

export function travel(place, azimuth, metres) {
  const up = pointAt(place.latitude, place.longitude);
  const {east, north} = compass(place.longitude, up);
  const ahead = blend(north, Math.cos(radians(azimuth)), east, Math.sin(radians(azimuth)));
  return blend(up, Math.cos(metres / BALL), ahead, Math.sin(metres / BALL));
}

export function sightAngle(eyeHeight, targetHeight, metres) {
  const ball = BALL / (1 - BENDING);
  const turn = metres / ball;
  const eye = [0, ball + eyeHeight];
  const target = [Math.sin(turn) * (ball + targetHeight), Math.cos(turn) * (ball + targetHeight)];
  return degrees(Math.atan2(target[1] - eye[1], target[0] - eye[0]));
}

export function bearingAndDistance(from, to) {
  const up = pointAt(from.latitude, from.longitude);
  const target = pointAt(to.latitude, to.longitude);
  const {east, north} = compass(from.longitude, up);
  const [right, ahead] = [dot(target, east), dot(target, north)];
  return {azimuth: (degrees(Math.atan2(right, ahead)) + 360) % 360, metres: BALL * Math.atan2(Math.hypot(right, ahead), dot(target, up))};
}

export function stepsOut(near, wide) {
  const steps = [];
  for (let metres = near; metres < 1000; metres += near) {
    steps.push(metres);
  }
  for (let metres = 1000; metres <= FAR; metres += wide) {
    steps.push(metres);
  }
  return steps;
}

export function referenceAngle(heightAt, place, azimuth, steps) {
  const eyeHeight = heightAt(pointAt(place.latitude, place.longitude)) + EYE_LEVEL;
  const angles = steps.map((metres) => sightAngle(eyeHeight, heightAt(travel(place, azimuth, metres)), metres));
  return Math.max(...angles);
}

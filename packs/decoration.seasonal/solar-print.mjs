// Coordinates are print-space units on a transparent 360 × 155 plate.
export const shape = (d, fill, stroke = "none", width = 1) =>
  `<path d="${d}" fill="${fill}"${stroke === "none" ? "" : ` stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"`}/>`;
export const line = (d, stroke, width = 1, opacity = 1) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${opacity === 1 ? "" : ` opacity="${opacity}"`}/>`;
export const ellipse = (cx, cy, rx, ry, fill) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
export const group = (transform, ...children) => `<g transform="${transform}">${children.flat(Infinity).join("")}</g>`;
export const stamp = (x,y,angle,scale,...children) => group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`,...children);
export const fade = (opacity,...children) => `<g opacity="${opacity}">${children.flat(Infinity).join("")}</g>`;
export const ink = "#344b47", cream = "#f7e9bc";
const n = value => Number(value.toFixed(1));

export function leaf(x, y, angle, length, width, color, vein, back) {
  const l = length, w = width;
  return stamp(x,y,angle,1,
    shape(`M0 0Q${n(l*.22)} ${-w} ${l} ${n(-w*.36)}Q${n(l*.47)} ${n(w*1.18)} 0 0Z`,color),
    back ? shape(`M0 0Q${n(l*.44)} ${n(-w*.12)} ${l} ${n(-w*.36)}Q${n(l*.47)} ${n(w*1.18)} 0 0Z`,back) : "",
    line(`M1 0Q${n(l*.6)} ${n(-w*.06)} ${n(l*.91)} ${n(-w*.3)}`,vein,.85));
}

export function water(y, hue="#83b7b1") {
  return shape(`M36 155Q69 ${y+9} 114 ${y+11}T189 ${y+3}Q244 ${y-3} 289 ${y}T364 ${y-8}V156Z`,"url(#wash)") +
    line(`M100 ${y+8}q30 -4 52 -1m48 -7q33 -3 54 -1m51 -8q24 -4 51 -3 M164 ${y+17}q22 -3 40 -1m57 -4q38 -2 62 -2`,hue,1.2,.63);
}

export function ridge(y, color, profile = 0) {
  const curves = [
    `M47 155Q78 ${y+11} 103 ${y+12}q17 1 33 -7l23 -11q10 -3 20 2l22 6 30 -16q12 -7 25 -1l25 8 23 -3 35 -12 24 2V156Z`,
    `M18 156q42 -6 67 -11l35 -6 23 3 26 -12 18 -4 28 3 28 -17q6 -4 16 -2l20 6 33 -21q8 -5 18 -1l30 5v64Z`,
  ];
  return shape(curves[profile],color);
}

export function rush(x, y, size, green, light) {
  return group(`translate(${x} ${y}) scale(${size})`,
    shape("M0 0Q-3 -21 -26 -36Q-10 -29 0 0M0 0Q-4 -38 -14 -58Q-3 -50 3 0M3 0Q8 -44 30 -58Q13 -34 5 0M5 0Q15 -21 34 -27Q15 -13 7 0Z",green),
    shape("M2 0Q4 -36 12 -65Q6 -46 4 0M4 0Q14 -30 26 -37Q15 -24 6 0Z",light));
}

export function blossom(x, y, size, angle, petals, shade, pollen) {
  const arms = [0,72,144,216,288].map((a,i) => group(`rotate(${a})`,
    shape("M0 1C-3 0 -6 -5 -5 -8Q-4 -11 -1 -9Q2 -12 4 -9C7 -7 4 -2 0 1Z",i%2 ? petals : shade),
    line("M0 -1q-1 -3 -1 -5",shade === petals ? "#d8b87e" : petals,.65)));
  return stamp(x,y,angle,size,arms,ellipse(0,0,2.8,2.6,pollen),line("M-2 0l-1 -2m4 2 1 -3m-2 1 .3 -2",cream,.8));
}

export function swallow(x, y, scale, angle=0) {
  return stamp(x,y,angle,scale,
    shape("M-37 2l7 -4q4 -7 12 -5l8 4Q3 -22 30 -32Q16 -13 9 -2l20 10 13 -1 -13 10 -21 -7q-17 4 -27 -4Z","#354850"),
    shape("M-10 -3Q5 -18 26 -29L3 -4Z","#647b82"),
    shape("M4 4Q23 13 37 24Q13 21 -2 8Z","#2d434a"),
    shape("M-21 1q9 2 16 3l11 3q-14 6 -24 -2Z","#f0ddaf"),
    shape("M-29 -2q3 -4 9 -3l2 3 -8 3Z","#b65f43"),
    line("M5 -6 20 -22M11 -5l8 -12M9 9l16 8","#9ba49a",.9),ellipse(-25,-3.5,1.05,1.05,"#f4e8c6"));
}

export function wingedInsect(x, y, scale, angle, color, markings, body="#49403b") {
  return stamp(x,y,angle,scale,
    shape("M0 1C-8 1 -23 -8 -25 -19Q-25 -26 -17 -23Q-4 -20 0 -4C0 -17 8 -26 17 -29Q27 -33 25 -22C23 -10 13 -2 3 1Q17 1 15 9Q13 17 5 16Q0 14 0 4Q-5 16 -13 13Q-23 10 -17 4Q-12 -1 0 1Z",color,body,1),
    shape("M-24 -19q0 -9 7 -4q6 3 10 8l-9 -4 2 5 -7 -5 4 7ZM8 -15q6 -12 15 -14q5 5 -3 16l1 -9 -6 8 1 -7Z",markings),
    line("M0 0q-9 -6 -16 -8M2 -1l17 -17M3 4l8 5M-2 4l-9 5",markings,1.1),
    line("M1 2l2 12M1 1l-3 -7M1 1l6 -6",body,1.4),ellipse(1,2,1.8,4,body));
}

export function mountain(x,y,scale,face,shadow,snow) {
  return stamp(x,y,0,scale,
    shape("M0 0l17 -10 14 -18 8 -5 13 -25 8 -10 10 15 8 7 15 19 14 8 16 19Z",face),
    shape("M58 -66l-8 31 11 -9 7 19 -4 9 22 16H38l14 -14 -8 5 10 -20 -7 6Z",shadow),
    shape("M34 -31l6 -5 12 -23 7 -9 11 16 7 6 7 10 -14 -8 1 6 -12 -12 -8 10 3 -15 -10 17 3 -11Z",snow),
    line("M18 -10l20 -15m38 9 9 6m-29 -24 -8 16",snow,1.2,.75));
}

export function bird(x,y,scale,angle,back,belly,face) {
  return stamp(x,y,angle,scale,
    shape("M-28 -3l8 -2q2 -9 12 -9q10 0 14 7q5 2 11 11l19 3 -2 3 -17 1q-8 3 -14 1Q-13 13 -21 2Z",back,ink,.8),
    shape("M-18 -1q4 7 11 6q12 7 21 3Q5 18 -9 10Q-17 8 -18 -1Z",belly),
    shape("M-1 -5Q11 -4 20 6Q8 9 1 3Z",face),
    line("M3 -3l11 6M4 1l12 4",belly,.8),
    shape("M-29 -3l9 -3 -1 5Z","#826348"),
    ellipse(-15,-6,3.9,3.4,face),ellipse(-15,-6,1.6,1.6,"#262f31"),ellipse(-15.5,-6.5,.6,.6,"#f8eeca"),
    line("M-3 12l-1 4 -3 1m13 -6 1 4 3 1","#866c59",1.5));
}

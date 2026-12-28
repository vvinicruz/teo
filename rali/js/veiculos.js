/**
 * os três veículos: carro de rali, caminhonete e moto de trilha.
 * tudo que muda de um para o outro na física, na largada, na câmera e nos textos mora aqui.
 * tudo em metros, quilos, segundos e newtons.
 */

const CARRO = {
  id: 'carro',
  name: 'carro',
  long: 'carro de rali',
  line: 'equilibrado: gruda no chão e perdoa erro',
  your: 'seu carro',
  same: 'o mesmo carro',
  leaves: 'sai do carro',
  tag: 'nome no aerofólio',
  hand: 'freio de mão',
  hood: 'capô',
  spec: {
    mass: 1120, inertiaYaw: 1650, inertiaPitch: 1750, inertiaRoll: 620,
    /** distância do centro até cada eixo, meia bitola, altura do peso e raio da roda. */
    front: 1.27, rear: 1.21, half: 0.77, cg: 0.46, wheel: 0.335,
    spring: 34000, bump: 3300, rebound: 3900,
    /** curso da suspensão: onde começa o batente, o máximo, e quanto a roda pende no ar. */
    stop: 0.2, deep: 0.3, droop: 0.13,
    load: 26000, axle: 15000,
    power: 205000, force: 10200, drag: 1.12, coast: 900, back: 5200,
    /** quanto de motor e de freio vai para a frente e para trás. */
    drive: [0.44, 0.56], brakes: [0.6, 0.4], brake: 1.05, slip: 3000,
    /** velocidade (m/s) no limite de giro de cada marcha. */
    gears: [13.5, 21, 29.5, 38, 46.5, 56], redline: 7600, idle: 1100, top: 54,
    /** volante todo virado, parado e a 165 km/h. */
    lock: [0.6, 0.15],
    /** aderência, peso do piso fofo e do piso ruim em relação ao carro. */
    tyre: 1, soft: 1, rough: 1, lift: 0.75,
  },
  /** cápsula que bate nas coisas: meia distância entre as pontas e raio. */
  body: { half: 1.18, r: 0.86 },
  /** folgas da linha ideal: da beira, do obstáculo, e quantos metros antes dele já está no lado livre. */
  margin: { edge: 1.25, clear: 1.6, early: 5 },
  /** espaço que os rivais deixam: [perto demais, para ultrapassar, lado a lado], e o comprimento a mais que o do carro. */
  room: [2.4, 2.7, 2.3], extra: 0,
  /** distância entre um e outro na largada. */
  grid: 8,
  /** marca do pneu: metade da largura e o peso mínimo para marcar. */
  tread: 0.225, press: 200,
  /** ponta do escapamento: [esquerda, altura, frente]. */
  pipe: [0.5, 0.32, -1.95],
  /** o que cada roda levanta do chão, em relação ao carro: nuvem, pedaços, altura e tamanho. */
  spray: { puff: 1, chip: 1, up: 1, size: 1 },
};

const CAMINHONETE = {
  id: 'caminhonete',
  name: 'caminhonete',
  long: 'caminhonete',
  line: 'pesada e alta: passa fácil por barro, água e buraco',
  your: 'sua caminhonete',
  same: 'a mesma caminhonete',
  leaves: 'sai da caminhonete',
  tag: 'nome na tampa traseira',
  hand: 'freio de mão',
  hood: 'capô',
  spec: {
    mass: 1780, inertiaYaw: 3240, inertiaPitch: 3500, inertiaRoll: 1300,
    front: 1.52, rear: 1.53, half: 0.83, cg: 0.74, wheel: 0.41,
    spring: 42000, bump: 4500, rebound: 5400,
    stop: 0.26, deep: 0.38, droop: 0.2,
    load: 42000, axle: 24000,
    power: 300000, force: 15400, drag: 1.7, coast: 1400, back: 8200,
    drive: [0.42, 0.58], brakes: [0.6, 0.4], brake: 1.0, slip: 4770,
    gears: [11.5, 18.5, 26, 34, 42, 51.5], redline: 6000, idle: 750, top: 49.5,
    lock: [0.64, 0.182],
    tyre: 0.93, soft: 0.5, rough: 1.12, lift: 0.75,
  },
  body: { half: 1.42, r: 0.96 },
  margin: { edge: 1.35, clear: 1.75, early: 6 },
  room: [2.65, 2.95, 2.5], extra: 0.8,
  grid: 9,
  tread: 0.27, press: 300,
  pipe: [-0.66, 0.5, -2.28],
  spray: { puff: 1.12, chip: 1.2, up: 1.12, size: 1.2 },
};

const MOTO = {
  id: 'moto',
  name: 'moto',
  long: 'moto de trilha',
  line: 'leve e ágil: deita na curva, mas cai se bater forte',
  your: 'sua moto',
  same: 'a mesma moto',
  leaves: 'sai da moto',
  tag: 'nome na camisa',
  hand: 'freio de trás',
  hood: 'capacete',
  spec: {
    mass: 205, inertiaYaw: 46, inertiaPitch: 62, inertiaRoll: 30,
    front: 0.77, rear: 0.7, half: 0, cg: 0.72, wheel: 0.345,
    spring: 10500, bump: 950, rebound: 1250,
    stop: 0.22, deep: 0.32, droop: 0.2,
    load: 9000, axle: 3600,
    power: 41000, force: 1780, drag: 0.36, coast: 170, back: 420,
    drive: [0, 1], brakes: [0.68, 0.32], brake: 1.0, slip: 560,
    gears: [9.5, 15, 21.5, 29, 37.5, 48.5], redline: 10800, idle: 1700, top: 46.5,
    lock: [0.42, 0.092],
    tyre: 1, soft: 0.95, rough: 1, lift: 0.55,
    /** o piloto deita no máximo isto (radianos); quanto o pneu deitado puxa para dentro; força para a moto não atravessar; e a pancada (m/s) que derruba. */
    lean: 0.92, camber: 0.12, align: 9, fall: 8.5,
  },
  body: { half: 0.72, r: 0.36 },
  margin: { edge: 1, clear: 1.2, early: 8 },
  room: [1.25, 1.55, 1.2], extra: -1.9,
  grid: 5,
  tread: 0.085, press: 60,
  pipe: [-0.16, 0.86, -0.92],
  spray: { puff: 0.95, chip: 1.7, up: 1.35, size: 0.72 },
};

export const VEICULOS = { carro: CARRO, caminhonete: CAMINHONETE, moto: MOTO };
export const FROTA = Object.values(VEICULOS);

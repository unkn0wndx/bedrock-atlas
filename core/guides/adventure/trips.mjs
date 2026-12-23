// Los destinos de "Preparar una aventura": qué se consigue, qué llevar, cómo llegar y qué te
// espera. Solo datos de Minecraft Bedrock; de dónde sale cada uno está en docs/guides/adventure.md.
//
// Una línea es un texto, o { text, since, until } si solo vale en algunas versiones (version.mjs).
// Si algo cambió en la 1.21, la línea vieja llega hasta la "1.20.999": así ninguna versión de en
// medio se queda sin ella.
// Los lugares usan los nombres del motor ("fortress"), con su dimensión.
// Cada destino tiene que leerse en un minuto: adventure.test.mjs cuenta las palabras.

/**
 * @typedef {import('../version.mjs').InVersions} InVersions
 * @typedef {string|(InVersions & { text: string })} Line
 * @typedef {InVersions & { kind: 'structure'|'biome', id: string, dim: 'overworld'|'nether'|'end' }} Place
 *
 * @typedef {InVersions & {
 *   item: keyof typeof import('./items.mjs').ITEMS,
 *   why: string,
 *   amount?: number,      cuántos si vas solo (sin esto, 1)
 *   team?: number,        cuántos lleva cada quien si van varios; sin esto, los mismos
 *   shared?: boolean,     va una sola vez aunque vayan varios
 *   help?: boolean,       ayuda, pero se puede ir sin eso
 *   places?: Place[],     dónde buscarlo en el mapa
 *   trip?: string,        el destino donde se consigue
 * }} Pack
 *
 * @typedef {object} Stage
 * @property {string} id
 * @property {string} title
 * @property {Pack[]} pack
 * @property {boolean} [extra]    la lista se suma a la de la etapa anterior
 * @property {Place[]} [places]   a dónde se va
 * @property {string} [after]     destino que hay que terminar antes
 * @property {Line[]} arrive      cómo llegar y entrar
 * @property {Line[]} steps       en orden
 * @property {Line[]} dangers
 *
 * @typedef {InVersions & {
 *   id: string, title: string, dim: 'overworld'|'nether'|'end',
 *   gain: string,          en la tarjeta: lo mejor que se consigue
 *   gains: Line[],
 *   level: 1|2|3, levelWhy: string,
 *   team?: string,         qué cambia si van varios
 *   stages: Stage[],
 * }} Trip
 */

/** Qué tan difícil es. */
export const LEVELS = Object.freeze({ 1: 'Fácil', 2: 'Media', 3: 'Difícil' });

const place = (dim, id, when) => ({ kind: 'structure', id, dim, ...when });
const biome = (dim, id, when) => ({ kind: 'biome', id, dim, ...when });

/** @type {readonly Trip[]} */
export const TRIPS = Object.freeze([
  {
    id: 'treasure',
    title: 'Buscar un tesoro',
    dim: 'overworld',
    since: '1.4',
    gain: 'Corazón del Mar, hierro y esmeraldas',
    gains: [
      'Un Corazón del Mar seguro, para hacer un Conducto.',
      'Hierro y esmeraldas en el naufragio.',
      { text: 'Con suerte, discos de música.', until: '1.21.129' },
      { text: 'Con suerte, una armadura de nautilo.', since: '1.21.130' },
    ],
    level: 1,
    levelWhy: 'Casi todo es nadar y cavar.',
    team: 'Cada cofre trae un solo Corazón del Mar: busquen uno por persona.',
    stages: [
      {
        id: 'wreck',
        title: 'El naufragio',
        places: [place('overworld', 'shipwreck')],
        pack: [
          { item: 'boat', why: 'Muchos quedan lejos de la costa.' },
          { item: 'food', amount: 8, why: 'Nadar da hambre.' },
          { item: 'axe', why: 'Para abrirte paso por el casco.' },
          { item: 'water_breathing', help: true, why: 'Tres minutos sin salir por aire.' },
        ],
        arrive: ['Unos están hundidos y otros varados en la playa, que son los más fáciles.'],
        steps: [
          'Busca hasta tres cofres: uno en la proa y dos en la popa, arriba y abajo.',
          'El de abajo en la popa trae siempre un mapa del tesoro.',
        ],
        dangers: ['Vigila las burbujas y sal a respirar a tiempo.', 'Ahogados: algunos lanzan tridentes.'],
      },
      {
        id: 'chest',
        title: 'El cofre enterrado',
        places: [place('overworld', 'buried_treasure')],
        pack: [
          { item: 'shovel', why: 'Vas a cavar arena y grava.' },
          { item: 'treasure_map', help: true, why: 'Sale en el naufragio. Con tu mapa de aquí puedes ir directo.' },
        ],
        arrive: ['Está en la playa, casi siempre a pocos bloques de hondo.'],
        steps: ['Párate en la X y la Z exactas que da tu mapa.', 'Cava ahí mismo hasta dar con el cofre.'],
        dangers: ['Arena y grava te caen encima: cava con espacio a los lados.'],
      },
    ],
  },
  {
    id: 'raid',
    title: 'Saqueadores e invasión',
    dim: 'overworld',
    since: '1.11',
    experiment: '1.10',
    gain: 'Ballesta, tótems y descuentos con aldeanos',
    gains: [
      'Héroe de la aldea: 30 % de descuento por 40 minutos.',
      'En Normal y Difícil, los evocadores de la invasión dejan tótems.',
      { text: 'Aliados (allays) presos junto al puesto: libéralos.', since: '1.19' },
    ],
    level: 2,
    levelWhy: 'El puesto es llevadero; la invasión son 3 oleadas en Fácil, 5 en Normal y 7 en Difícil.',
    team: 'Solo es Héroe de la aldea quien haya matado al menos a un asaltante.',
    stages: [
      {
        id: 'outpost',
        title: 'El puesto',
        places: [place('overworld', 'pillager_outpost')],
        pack: [
          { item: 'iron_armor', why: 'Disparan varios a la vez.' },
          { item: 'sword', why: 'Para rematar de cerca.' },
          { item: 'shield', why: 'Agáchate y para las flechas.' },
          { item: 'bow', why: 'Para los que están en la torre.' },
          { item: 'arrows', amount: 64, why: 'Son unos ocho, y salen más.' },
          { item: 'food', amount: 16, why: 'Para recuperarte entre peleas.' },
        ],
        arrive: ['El cofre está en el piso más alto de la torre.'],
        steps: [
          { text: 'Vence al capitán, el del estandarte: deja una botella siniestra.', since: '1.21' },
          { text: 'Si vences al capitán, el del estandarte, te da Mal presagio.', until: '1.20.999' },
          'Sube por el cofre: la mitad de las veces trae ballesta.',
        ],
        dangers: [
          'Siguen saliendo saqueadores: toma lo tuyo y vete.',
          { text: 'Con Mal presagio, entrar a una aldea empieza la invasión.', until: '1.20.999' },
        ],
      },
      {
        id: 'raid',
        title: 'La invasión',
        extra: true,
        places: [place('overworld', 'village')],
        pack: [
          { item: 'ominous_bottle', shared: true, why: 'Es lo que empieza la invasión.' },
          { item: 'arrows', amount: 128, team: 64, why: 'Son muchos y conviene pegarles de lejos.' },
          { item: 'cobblestone', amount: 64, shared: true, why: 'Encierra a los aldeanos antes de empezar.' },
          { item: 'golden_apple', amount: 2, help: true, why: 'Para las últimas oleadas.' },
          { item: 'milk', help: true, why: 'Quita los efectos de las brujas. Tómala ya empezada: antes la cancela.' },
        ],
        arrive: [
          { text: 'Bebe la botella y entra a la aldea: empieza a los 30 segundos.', since: '1.21' },
          { text: 'Entra a la aldea con Mal presagio y empieza.', until: '1.20.999' },
        ],
        steps: [],
        dangers: [
          'Pierdes si mueren todos los aldeanos, o si rompen todas sus camas, campanas y mesas de trabajo.',
          '¿Falta uno? Pueden salir bajo tierra: busca en las cuevas.',
        ],
      },
    ],
  },
  {
    id: 'trial_chambers',
    title: 'Cámaras de desafío',
    dim: 'overworld',
    since: '1.21',
    gain: 'Bóvedas con premios y la Maza',
    gains: ['Bóvedas con esmeraldas, diamantes y, con suerte, un tridente.', 'Vara de vorágine y núcleo pesado: juntos hacen la Maza.'],
    level: 2,
    levelWhy: 'Peleas cuarto por cuarto, a tu ritmo.',
    team: 'Salen más monstruos, y la llave que suelta un generador le toca a cada quien.',
    stages: [
      {
        id: 'trial',
        title: 'Los desafíos',
        places: [place('overworld', 'trial_chambers')],
        pack: [
          { item: 'iron_armor', why: 'O mejor: salen varios monstruos juntos.' },
          { item: 'sword', why: 'La Vorágine rebota las flechas: va de cerca.' },
          { item: 'shield', why: 'Agáchate y para las flechas.' },
          { item: 'pickaxe', why: 'Se llega excavando.' },
          { item: 'cobblestone', amount: 64, why: 'Para taparte y marcar el camino.' },
          { item: 'food', amount: 32, why: 'Son muchas peleas seguidas.' },
          { item: 'milk', help: true, why: 'Quita el veneno de arañas y ciénagos.' },
          { item: 'healing', amount: 2, help: true, why: 'Para un apuro.' },
        ],
        arrive: ['Está bajo tierra, entre Y -40 y 0. Baja en escalera.'],
        steps: [
          'Acércate a un generador de desafío: se prende a 14 bloques.',
          'Vence a todos. La mitad de las veces suelta una llave.',
          'Abre una bóveda. Cada quien abre cada una solo una vez.',
        ],
        dangers: ['El viento de la Vorágine te avienta: no pelees junto a un hueco.'],
      },
      {
        id: 'ominous',
        title: 'El siniestro, si te animas',
        extra: true,
        pack: [
          { item: 'ominous_bottle', shared: true, trip: 'raid', why: 'La deja el capitán de los saqueadores.' },
          { item: 'diamond_armor', why: 'Los monstruos salen mejor armados.' },
          { item: 'golden_apple', amount: 4, help: true, why: 'Para aguantar cada cuarto.' },
        ],
        arrive: ['Bebe la botella cerca de un generador y se vuelve siniestro.'],
        steps: [
          'Al vencerlo, 30 % de las veces da una llave de desafío siniestro.',
          'Úsala en una bóveda siniestra: 7.5 % de que salga el núcleo pesado.',
        ],
        dangers: ['También caen proyectiles y pociones sobre ti: no te quedes quieto.'],
      },
    ],
  },
  {
    id: 'monument',
    title: 'Monumento oceánico',
    dim: 'overworld',
    gain: 'Esponjas, oro y prismarina',
    gains: ['Ocho bloques de oro en el centro.', 'Una esponja mojada por cada guardián ancestral.', 'Prismarina y linternas marinas.'],
    level: 2,
    levelWhy: 'Lo difícil es respirar y no perderte.',
    stages: [
      {
        id: 'monument',
        title: 'El monumento',
        places: [place('overworld', 'monument')],
        pack: [
          { item: 'water_breathing', amount: 3, why: 'Alargadas con redstone duran 8 minutos cada una.' },
          { item: 'iron_armor', why: 'O mejor: el rayo no se esquiva.' },
          { item: 'sword', why: 'Bajo el agua va mejor que el arco.' },
          { item: 'cobblestone', amount: 32, why: 'Tápate con un bloque y el rayo se corta.' },
          { item: 'pickaxe', why: 'Para el oro, al final.' },
          { item: 'food', amount: 32, why: 'Vas a recibir muchos golpes.' },
          { item: 'night_vision', amount: 2, help: true, why: 'Adentro casi no se ve.' },
          { item: 'water_helmet', help: true, why: 'Con Afinidad acuática, además, picas normal.' },
          { item: 'milk', help: true, why: 'Quita la fatiga, ya sin guardianes ancestrales.' },
        ],
        arrive: ['Está en el océano profundo, con el techo en Y 56.'],
        steps: [
          'Mata a los tres guardianes ancestrales: uno arriba y uno en cada ala.',
          'Ahora sí, pica: el oro está dentro de prismarina oscura.',
          'Busca la sala de esponjas. Se entra por el piso y no siempre hay.',
        ],
        dangers: [
          'Fatiga de extracción: con un guardián ancestral vivo casi no puedes picar. En Bedrock, si tomas leche te la vuelve a poner.',
          'El rayo de los guardianes alcanza 15 bloques.',
          { text: 'Desde la 26.70 los guardianes pegan más fuerte.', since: '26.70' },
        ],
      },
    ],
  },
  {
    id: 'mansion',
    title: 'Mansión del bosque',
    dim: 'overworld',
    since: '1.1',
    gain: 'Tótems de la inmortalidad',
    gains: [
      'Un tótem por cada evocador.',
      'Con suerte, una manzana dorada encantada.',
      { text: 'Aliados (allays) presos en las celdas.', since: '1.19' },
    ],
    level: 3,
    levelWhy: 'Suele quedar lejos y adentro pegan duro.',
    stages: [
      {
        id: 'mansion',
        title: 'La mansión',
        places: [place('overworld', 'mansion')],
        pack: [
          { item: 'diamond_armor', why: 'Con Protección: es lo que frena los colmillos.' },
          { item: 'sword', why: 'Para los pasillos.' },
          { item: 'bow', why: 'Dale al evocador desde lejos.' },
          { item: 'arrows', amount: 64, why: 'Hay más de un evocador.' },
          { item: 'torches', amount: 64, why: 'Está oscuro y también salen monstruos.' },
          { item: 'food', amount: 32, why: 'Es grande y tarda.' },
          { item: 'bed', why: 'Duerme cerca: si mueres, regresas ahí.' },
          { item: 'golden_apple', amount: 4, help: true, why: 'Para un cuarto lleno.' },
          { item: 'healing', amount: 2, help: true, why: 'Para un apuro.' },
        ],
        arrive: ['Sale en bosques oscuros.', 'Si llegas y no está, márcala “No existe” en el mapa y busca la siguiente.'],
        steps: ['Ilumina cuarto por cuarto.', 'Si ves un evocador, ve por él primero: llama a tres Vex cada vez.', 'Los que venzas ya no vuelven a salir.'],
        dangers: [
          { text: 'Vindicador: su hacha quita 13 de vida en Normal, sin armadura.', until: '1.18.29' },
          { text: 'Vindicador: su hacha quita 13 de vida en Normal, sin armadura, y te deja 5 segundos sin escudo.', since: '1.18.30' },
          'Colmillos del evocador: salen en línea; muévete de lado.',
        ],
      },
    ],
  },
  {
    id: 'ancient_city',
    title: 'Ciudad antigua',
    dim: 'overworld',
    since: '1.19',
    experiment: '1.18.30',
    gain: 'Sigilo rápido y manzanas doradas encantadas',
    gains: ['Libros de Sigilo rápido: más o menos en uno de cada cuatro cofres.', 'Manzanas doradas encantadas y fragmentos resonantes.'],
    level: 3,
    levelWhy: 'Tranquila si no haces ruido; si lo haces, no.',
    team: 'Un grito le cuenta a todos los que estén a 16 bloques: vayan separados.',
    stages: [
      {
        id: 'city',
        title: 'La ciudad',
        places: [place('overworld', 'ancient_city')],
        pack: [
          { item: 'wool', amount: 64, why: 'Pisar lana no hace ruido.' },
          { item: 'pickaxe', why: 'Se llega excavando.' },
          { item: 'torches', amount: 32, why: 'La luz no llama al Guardia (Warden), pero ponerlas hace ruido: lejos de los sensores.' },
          { item: 'food', amount: 16, why: 'Agachado se avanza despacio.' },
          { item: 'night_vision', amount: 2, help: true, why: 'Para ver los sensores a tiempo.' },
          { item: 'swiftness', help: true, why: 'Para irte rápido si sale el Guardia.' },
        ],
        arrive: ['El piso está en Y -51, casi siempre bajo montañas. Baja en escalera.'],
        steps: [
          'Camina siempre agachado y no pises los sensores.',
          'Pon lana entre el sensor y el aullador para que no le avise.',
          'Nunca te pares sobre un aullador: grita aunque vayas agachado.',
          'Abrir un cofre hace ruido: que no haya un sensor a 8 bloques.',
        ],
        dangers: [
          'Al cuarto grito sale el Guardia. La cuenta baja uno cada 10 minutos: si van tres, aléjate y espera.',
          'No lo pelees: 500 de vida y 30 por golpe en Normal.',
          'Su rayo atraviesa paredes y armadura. También te huele, aunque vayas agachado: pon distancia. Se va si pasa un minuto sin notarte.',
        ],
      },
    ],
  },
  {
    id: 'wither',
    title: 'Invocar al Wither',
    dim: 'overworld',
    gain: 'Estrella del Nether, para hacer un Faro',
    gains: ['Una estrella del Nether segura: con ella se hace el Faro.'],
    level: 3,
    levelWhy: 'En Bedrock es más duro que en Java: 300 de vida en Fácil, 450 en Normal y 600 en Difícil.',
    stages: [
      {
        id: 'parts',
        title: 'Las piezas',
        pack: [
          { item: 'wither_skull', amount: 3, shared: true, trip: 'fortress', why: 'La suelta uno de cada 40 esqueletos Wither; con Saqueo III, uno de cada 12.' },
          { item: 'soul_sand', amount: 4, shared: true, why: 'Para el cuerpo.', places: [biome('nether', 'soul_sand_valley', { since: '1.16' })] },
        ],
        arrive: [],
        steps: [],
        dangers: [],
      },
      {
        id: 'fight',
        title: 'La pelea',
        extra: true,
        pack: [
          { item: 'diamond_armor', why: 'Con Protección: explota tres veces.' },
          { item: 'bow', why: 'Para la primera mitad.' },
          { item: 'arrows', amount: 128, team: 64, why: 'Su vida no sube si van varios.' },
          { item: 'sword', why: 'Con Castigo, para la segunda mitad.' },
          { item: 'golden_apple', amount: 12, why: 'En Fácil bastan 6; en Difícil, 16.' },
          { item: 'food', amount: 32, why: 'La pelea es larga.' },
          { item: 'milk', amount: 2, why: 'Quita el efecto Wither.' },
          { item: 'strength', amount: 2, help: true, why: 'Para pegar de cerca.' },
          { item: 'healing', amount: 4, help: true, why: 'Arrojadiza: te cura y a él lo daña.' },
          { item: 'totem', help: true, trip: 'mansion', why: 'Llévalo en la mano.' },
        ],
        arrive: ['Elige un llano lejos de tu casa: rompe casi todo.'],
        steps: [
          'Arma una T de arena de almas y ponle las calaveras arriba, al último.',
          'Aléjate: a los 11 segundos explota.',
          'Flechas hasta la mitad, siempre de lejos: ahí explota otra vez.',
          'Desde ese momento las flechas no le hacen nada: ve con la espada.',
          'Aléjate en cuanto muera: explota de nuevo. Luego recoge la estrella.',
        ],
        dangers: ['Embiste y atraviesa casi todo, menos la obsidiana.', 'En Normal y Difícil, a la mitad salen esqueletos Wither.'],
      },
    ],
  },
  {
    id: 'nether',
    title: 'Nether por primera vez',
    dim: 'nether',
    gain: 'Cuarzo, atajos y el paso a las pociones',
    gains: ['Cuarzo y piedra luminosa.', 'Atajos: un bloque allá son ocho aquí.', 'De ahí sale lo de las pociones y lo del End.'],
    level: 2,
    levelWhy: 'Con hierro y sin prisa se puede.',
    stages: [
      {
        id: 'portal',
        title: 'El primer viaje',
        places: [place('overworld', 'ruined_portal', { since: '1.16' })],
        pack: [
          { item: 'obsidian', amount: 10, shared: true, why: 'Se saca con pico de diamante.' },
          { item: 'flint_and_steel', why: 'Prende el portal, y otra vez si un ghast lo apaga.' },
          { item: 'iron_armor', why: 'Completa, para los sustos.' },
          { item: 'gold_helmet', why: 'Una pieza de oro basta para que los piglins no te ataquen.' },
          { item: 'sword', why: 'Para lo que se acerque.' },
          { item: 'cobblestone', amount: 128, why: 'Tapa la lava y hace puentes.' },
          { item: 'food', amount: 16, why: 'Allá casi no hay.' },
          { item: 'bow', help: true, why: 'Para los ghasts.' },
          { item: 'arrows', amount: 32, help: true, why: 'Con pocas alcanza.' },
        ],
        arrive: [
          'Marco de 4×5 sin esquinas, prendido por dentro.',
          { text: 'Un portal en ruinas ya trae parte del marco, y su cofre puede tener obsidiana.', since: '1.16' },
        ],
        steps: ['Al llegar, encierra el portal con adoquín: aguanta a los ghasts.', 'Anota dónde está: allá la brújula no sirve.'],
        dangers: [
          'Lava por todos lados: no caves derecho hacia abajo.',
          'El agua se evapora y las camas explotan.',
          { text: 'Abrir cofres o picar oro enoja a los piglins cercanos.', since: '1.16' },
          'No le pegues a un piglin zombificado: se te echan encima los demás.',
        ],
      },
    ],
  },
  {
    id: 'fortress',
    title: 'Fortaleza del Nether',
    dim: 'nether',
    gain: 'Varas de Blaze, verrugas y calaveras',
    gains: ['Varas de Blaze: para pociones y ojos de Ender.', 'Verrugas del Nether: la base de casi toda poción.', 'Calaveras para invocar al Wither.'],
    level: 2,
    levelWhy: 'Los Blazes queman y casi no hay dónde taparse.',
    team: 'Las 8 varas alcanzan para todos: el portal del End es uno solo.',
    stages: [
      {
        id: 'fortress',
        title: 'La fortaleza',
        places: [place('nether', 'fortress')],
        pack: [
          { item: 'iron_armor', why: 'O mejor.' },
          { item: 'gold_helmet', why: 'Para cruzar entre piglins.' },
          { item: 'sword', why: 'Con Saqueo caen más varas y calaveras.' },
          { item: 'shield', why: 'Agáchate y para las bolas de fuego.' },
          { item: 'cobblestone', amount: 64, why: 'Hace puentes y cierra pasillos.' },
          { item: 'food', amount: 16, why: 'Vas a estar un rato.' },
          { item: 'fire_resistance', amount: 2, help: true, why: 'Quita el fuego y la lava, no los golpes.' },
          { item: 'milk', help: true, why: 'Quita el efecto Wither.' },
        ],
        arrive: ['Suele estar sobre lava: llega con bloques en la mano.'],
        steps: [
          'Los Blazes salen de un generador al aire libre. La mitad deja vara, y solo si los matas tú.',
          'Junta 8: seis para los ojos de Ender, una para el puesto de destilado y una para su combustible.',
          'Las verrugas crecen junto a unas escaleras, en arena de almas. Llévate las dos.',
        ],
        dangers: ['Esqueletos Wither: no caben en un hueco de 2 de alto. Pégales desde ahí.', 'Su golpe te va quitando vida por 10 segundos.'],
      },
    ],
  },
  {
    id: 'bastion',
    title: 'Bastión en ruinas',
    dim: 'nether',
    since: '1.16',
    gain: 'Bloques de oro y netherita',
    gains: [
      { text: 'La mejora de inframundita, la del equipo de netherita: segura en el cofre del tesoro y 10 % en los demás.', since: '1.20', experiment: '1.19.80' },
      'Bloques de oro.',
      'Con suerte, netherita y el disco Pigstep.',
    ],
    level: 3,
    levelWhy: 'Muchos piglins juntos y poco espacio.',
    stages: [
      {
        id: 'bastion',
        title: 'El bastión',
        places: [place('nether', 'bastion_remnant')],
        pack: [
          { item: 'diamond_armor', why: 'Tres piezas; la cuarta va de oro.' },
          { item: 'gold_helmet', why: 'Sin oro te atacan todos.' },
          { item: 'sword', why: 'Para cuando se acerquen.' },
          { item: 'bow', why: 'Para sacarlos de uno en uno.' },
          { item: 'arrows', amount: 64, why: 'Los brutos aguantan mucho.' },
          { item: 'cobblestone', amount: 64, why: 'Tápate antes de abrir un cofre.' },
          { item: 'food', amount: 32, why: 'Para recuperarte.' },
          { item: 'fire_resistance', amount: 2, help: true, why: 'Hay lava en la sala del tesoro.' },
          { item: 'golden_apple', amount: 4, help: true, why: 'Contra los brutos.' },
          { item: 'gold_ingot', amount: 32, help: true, why: 'Afuera, dáselos a los piglins: a veces dan perlas y pociones.' },
        ],
        arrive: ['Hay cuatro tipos. El que trae sala del tesoro es el que más vale.', 'No salen en los deltas de basalto.'],
        steps: ['Rodéalo y ubica a los brutos antes de entrar.', 'Sácalos de uno en uno con flechas.', 'Encierra a los demás con bloques y abre los cofres.'],
        dangers: [
          { text: 'Piglin bruto: ataca aunque lleves oro. Tiene 50 de vida y no vuelve a salir.', since: '1.16.20' },
          'Abrir cofres o romper oro enoja a los piglins cercanos, aunque lleves oro.',
        ],
      },
    ],
  },
  {
    id: 'end',
    title: 'El End y la dragona',
    dim: 'end',
    gain: 'Mucha experiencia y el paso a la Elytra',
    gains: ['12,000 puntos de experiencia la primera vez.', 'El huevo de dragona.', 'Se abre el paso a las ciudades del End.'],
    level: 3,
    levelWhy: 'Sin los cristales, la pelea se vuelve manejable.',
    team: 'Los 12 ojos son del portal, no de cada quien. Repártanse las torres.',
    stages: [
      {
        id: 'eyes',
        title: 'Los ojos de Ender',
        pack: [
          { item: 'blaze_rod', amount: 6, shared: true, trip: 'fortress', why: 'Cada una da 2 polvos.' },
          {
            item: 'ender_pearl',
            amount: 12,
            shared: true,
            why: 'La mitad de los Enderman deja una.',
            places: [biome('nether', 'warped_forest', { since: '1.16' })],
          },
        ],
        arrive: ['Cada ojo: una perla y un polvo de Blaze. El portal lleva 12.'],
        steps: [],
        dangers: [],
      },
      {
        id: 'stronghold',
        title: 'La fortaleza',
        places: [place('overworld', 'stronghold')],
        pack: [
          { item: 'ender_eye', amount: 12, shared: true, why: 'Uno por marco; a veces alguno ya trae el suyo.' },
          { item: 'pickaxe', why: 'Está bajo tierra.' },
          { item: 'torches', amount: 64, why: 'Es un laberinto: marca por dónde pasaste.' },
          { item: 'bed', why: 'Duerme cerca del portal: si mueres, regresas ahí.' },
        ],
        arrive: ['Baja en escalera en el punto del mapa, hasta dar con ladrillos de piedra.'],
        steps: ['Rompe el generador de peces plateados de la sala del portal.', 'Pon los ojos y el portal se abre.', 'Salta con lo de la pelea encima: solo sales si la vences o si mueres.'],
        dangers: [],
      },
      {
        id: 'dragon',
        title: 'La dragona',
        pack: [
          { item: 'diamond_armor', why: 'Con Caída de pluma en las botas.' },
          { item: 'bow', why: 'Para los cristales y para ella.' },
          { item: 'arrows', amount: 128, team: 64, why: 'Son 10 cristales y vuela mucho.' },
          { item: 'sword', why: 'Para cuando se posa.' },
          { item: 'cobblestone', amount: 64, why: 'Para subir a las torres con reja.' },
          { item: 'pickaxe', why: 'Para romper la reja.' },
          { item: 'water_bucket', why: 'Frena caídas y espanta a los Enderman.' },
          { item: 'food', amount: 32, why: 'La pelea es larga.' },
          { item: 'slow_falling', amount: 2, help: true, why: 'Te avienta muy alto.' },
          { item: 'golden_apple', amount: 4, help: true, why: 'Para un apuro.' },
          { item: 'carved_pumpkin', help: true, why: 'Puesta, los Enderman no se enojan si los miras.' },
        ],
        arrive: [],
        steps: [
          'Rompe los cristales desde lejos: la curan y explotan. Dos tienen reja.',
          'Dispárale mientras vuela.',
          { text: 'Cuando se posa en el centro, pégale en la cabeza con la espada.', until: '26.39' },
          { text: 'Cuando se posa en el centro, pégale en la cabeza con la espada: las flechas le rebotan.', since: '26.40' },
        ],
        dangers: ['Aliento morado: sal de la nube.', 'No mires a los ojos a los Enderman.', 'Pelea lejos de la orilla: el vacío no perdona.'],
      },
    ],
  },
  {
    id: 'end_city',
    title: 'Ciudad del End',
    dim: 'end',
    gain: 'Elytra y cajas de Shulker',
    gains: ['Elytra, para planear: una por barco.', 'Corazas de Shulker: con dos y un cofre haces una caja.', 'Equipo de hierro y diamante ya encantado.'],
    level: 3,
    levelWhy: 'El riesgo no son los golpes, es caer al vacío.',
    team: 'Cada barco trae una sola Elytra: busquen uno por persona.',
    stages: [
      {
        id: 'city',
        title: 'La ciudad',
        after: 'end',
        places: [place('end', 'end_city')],
        pack: [
          { item: 'ender_pearl', amount: 16, why: 'Una abre el paso; las demás, para saltar entre islas.' },
          { item: 'cobblestone', amount: 128, why: 'Para puentes.' },
          { item: 'diamond_armor', why: 'Con Caída de pluma en las botas.' },
          { item: 'sword', why: 'Pégale al Shulker cuando se abre.' },
          { item: 'bow', why: 'Para los que quedan lejos.' },
          { item: 'arrows', amount: 64, why: 'Cada torre tiene varios Shulkers.' },
          { item: 'food', amount: 32, why: 'Allá no hay nada de comer.' },
          { item: 'slow_falling', amount: 2, help: true, why: 'Por si se te acaba la levitación muy alto.' },
          { item: 'water_bucket', help: true, why: 'También frena una caída.' },
          { item: 'ender_chest', help: true, why: 'Guarda ahí la Elytra apenas la tengas.' },
        ],
        arrive: [
          'Al vencer a la dragona sale una puerta chica en el aire, a unos 96 bloques del centro y en Y 75.',
          'Lánzale una perla y sales en las islas de afuera.',
        ],
        steps: ['Busca una ciudad con barco: flota a un lado y no todas lo tienen.', 'Sube la torre y cruza al barco. La Elytra está en un marco, junto a dos cofres.'],
        dangers: ['Las balas de Shulker te hacen flotar 10 segundos. En Bedrock flotas aunque pares el golpe con el escudo.', 'Los Enderman andan por todos lados: no los mires.'],
      },
    ],
  },
]);

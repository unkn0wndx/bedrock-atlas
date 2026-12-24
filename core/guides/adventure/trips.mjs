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
 * @typedef {InVersions & { kind: 'structure'|'biome', id: string, dim: 'overworld'|'nether'|'end', want?: string }} Place
 *   want: lo que tiene que haber adentro (WANTS de ui/src/map/inside.mjs)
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
 *   other: string,         otras palabras con las que se busca
 *   gain: string,          en la tarjeta: lo mejor que se consigue
 *   gains: Line[],
 *   level: 1|2|3, levelWhy: string,
 *   team?: string,         qué cambia si van varios
 *   stages: Stage[],
 * }} Trip
 */

/** Qué tan difícil es. */

import { perLanguage, t } from '../../i18n/index.mjs';

export const LEVELS = perLanguage(() => Object.freeze({ 1: t('Fácil'), 2: t('Media'), 3: t('Difícil') }));

const place = (dim, id, when) => ({ kind: 'structure', id, dim, ...when });
const biome = (dim, id, when) => ({ kind: 'biome', id, dim, ...when });

/** @type {() => readonly Trip[]} */
export const TRIPS = perLanguage(() => Object.freeze([
  {
    id: 'treasure',
    title: t('Buscar un tesoro'),
    other: t('barco hundido naufragio delfín corazón del mar'),
    dim: 'overworld',
    since: '1.4',
    gain: t('Corazón del Mar, hierro y esmeraldas'),
    gains: [
      t('Un Corazón del Mar seguro, para hacer un Conducto.'),
      t('Hierro y esmeraldas en el naufragio.'),
      { text: t('Con suerte, discos de música.'), until: '1.21.129' },
      { text: t('Con suerte, una armadura de nautilo.'), since: '1.21.130' },
    ],
    level: 1,
    levelWhy: t('Casi todo es nadar y cavar.'),
    team: t('Cada cofre trae un solo Corazón del Mar: busquen uno por persona.'),
    stages: [
      {
        id: 'wreck',
        title: t('El naufragio'),
        places: [place('overworld', 'shipwreck')],
        pack: [
          { item: 'boat', why: t('Muchos quedan lejos de la costa.') },
          { item: 'food', amount: 8, why: t('Nadar da hambre.') },
          { item: 'axe', why: t('Para abrirte paso por el casco.') },
          { item: 'water_breathing', help: true, why: t('Tres minutos sin salir por aire.') },
        ],
        arrive: [t('Unos están hundidos y otros varados en la playa, que son los más fáciles.')],
        steps: [
          t('Busca hasta tres cofres: uno en la proa y dos en la popa, arriba y abajo.'),
          t('El de abajo en la popa trae siempre un mapa del tesoro.'),
        ],
        dangers: [t('Vigila las burbujas y sal a respirar a tiempo.'), t('Ahogados: algunos lanzan tridentes.')],
      },
      {
        id: 'chest',
        title: t('El cofre enterrado'),
        places: [place('overworld', 'buried_treasure')],
        pack: [
          { item: 'shovel', why: t('Vas a cavar arena y grava.') },
          { item: 'treasure_map', help: true, why: t('Sale en el naufragio. Con tu mapa de aquí puedes ir directo.') },
        ],
        arrive: [t('Está en la playa, casi siempre a pocos bloques de hondo.')],
        steps: [t('Párate en la X y la Z exactas que da tu mapa.'), t('Cava ahí mismo hasta dar con el cofre.')],
        dangers: [t('Arena y grava te caen encima: cava con espacio a los lados.')],
      },
    ],
  },
  {
    id: 'raid',
    title: t('Saqueadores e invasión'),
    other: t('illagers bandera tótem ballesta'),
    dim: 'overworld',
    since: '1.11',
    experiment: '1.10',
    gain: t('Ballesta, tótems y descuentos con aldeanos'),
    gains: [
      t('Héroe de la aldea: 30 % de descuento por 40 minutos.'),
      t('En Normal y Difícil, los evocadores de la invasión dejan tótems.'),
      { text: t('Aliados (allays) presos junto al puesto: libéralos.'), since: '1.19' },
    ],
    level: 2,
    levelWhy: t('El puesto es llevadero; la invasión son 3 oleadas en Fácil, 5 en Normal y 7 en Difícil.'),
    team: t('Solo es Héroe de la aldea quien haya matado al menos a un asaltante.'),
    stages: [
      {
        id: 'outpost',
        title: t('El puesto'),
        places: [place('overworld', 'pillager_outpost')],
        pack: [
          { item: 'iron_armor', why: t('Disparan varios a la vez.') },
          { item: 'sword', why: t('Para rematar de cerca.') },
          { item: 'shield', why: t('Agáchate y para las flechas.') },
          { item: 'bow', why: t('Para los que están en la torre.') },
          { item: 'arrows', amount: 64, why: t('Son unos ocho, y salen más.') },
          { item: 'food', amount: 16, why: t('Para recuperarte entre peleas.') },
        ],
        arrive: [t('El cofre está en el piso más alto de la torre.')],
        steps: [
          { text: t('Vence al capitán, el del estandarte: deja una botella siniestra.'), since: '1.21' },
          { text: t('Si vences al capitán, el del estandarte, te da Mal presagio.'), until: '1.20.999' },
          t('Sube por el cofre: la mitad de las veces trae ballesta.'),
        ],
        dangers: [
          t('Siguen saliendo saqueadores: toma lo tuyo y vete.'),
          { text: t('Con Mal presagio, entrar a una aldea empieza la invasión.'), until: '1.20.999' },
        ],
      },
      {
        id: 'raid',
        title: t('La invasión'),
        extra: true,
        places: [place('overworld', 'village')],
        pack: [
          { item: 'ominous_bottle', shared: true, why: t('Es lo que empieza la invasión.') },
          { item: 'arrows', amount: 128, team: 64, why: t('Son muchos y conviene pegarles de lejos.') },
          { item: 'cobblestone', amount: 64, shared: true, why: t('Encierra a los aldeanos antes de empezar.') },
          { item: 'golden_apple', amount: 2, help: true, why: t('Para las últimas oleadas.') },
          { item: 'milk', help: true, why: t('Quita los efectos de las brujas. Tómala ya empezada: antes la cancela.') },
        ],
        arrive: [
          { text: t('Bebe la botella y entra a la aldea: empieza a los 30 segundos.'), since: '1.21' },
          { text: t('Entra a la aldea con Mal presagio y empieza.'), until: '1.20.999' },
        ],
        steps: [],
        dangers: [
          t('Pierdes si mueren todos los aldeanos, o si rompen todas sus camas, campanas y mesas de trabajo.'),
          t('¿Falta uno? Pueden salir bajo tierra: busca en las cuevas.'),
        ],
      },
    ],
  },
  {
    id: 'trial_chambers',
    title: t('Cámaras de desafío'),
    other: t('maza vorágine llave trial'),
    dim: 'overworld',
    since: '1.21',
    gain: t('Bóvedas con premios y la Maza'),
    gains: [t('Bóvedas con esmeraldas, diamantes y, con suerte, un tridente.'), t('Vara de vorágine y núcleo pesado: juntos hacen la Maza.')],
    level: 2,
    levelWhy: t('Peleas cuarto por cuarto, a tu ritmo.'),
    team: t('Salen más monstruos, y la llave que suelta un generador le toca a cada quien.'),
    stages: [
      {
        id: 'trial',
        title: t('Los desafíos'),
        places: [place('overworld', 'trial_chambers')],
        pack: [
          { item: 'iron_armor', why: t('O mejor: salen varios monstruos juntos.') },
          { item: 'sword', why: t('La Vorágine rebota las flechas: va de cerca.') },
          { item: 'shield', why: t('Agáchate y para las flechas.') },
          { item: 'pickaxe', why: t('Se llega excavando.') },
          { item: 'cobblestone', amount: 64, why: t('Para taparte y marcar el camino.') },
          { item: 'food', amount: 32, why: t('Son muchas peleas seguidas.') },
          { item: 'milk', help: true, why: t('Quita el veneno de arañas y ciénagos.') },
          { item: 'healing', amount: 2, help: true, why: t('Para un apuro.') },
        ],
        arrive: [t('Está bajo tierra, entre Y -40 y 0. Baja en escalera.')],
        steps: [
          t('Acércate a un generador de desafío: se prende a 14 bloques.'),
          t('Vence a todos. La mitad de las veces suelta una llave.'),
          t('Abre una bóveda. Cada quien abre cada una solo una vez.'),
        ],
        dangers: [t('El viento de la Vorágine te avienta: no pelees junto a un hueco.')],
      },
      {
        id: 'ominous',
        title: t('El siniestro, si te animas'),
        extra: true,
        pack: [
          { item: 'ominous_bottle', shared: true, trip: 'raid', why: t('La deja el capitán de los saqueadores.') },
          { item: 'diamond_armor', why: t('Los monstruos salen mejor armados.') },
          { item: 'golden_apple', amount: 4, help: true, why: t('Para aguantar cada cuarto.') },
        ],
        arrive: [t('Bebe la botella cerca de un generador y se vuelve siniestro.')],
        steps: [
          t('Al vencerlo, 30 % de las veces da una llave de desafío siniestro.'),
          t('Úsala en una bóveda siniestra: 7.5 % de que salga el núcleo pesado.'),
        ],
        dangers: [t('También caen proyectiles y pociones sobre ti: no te quedes quieto.')],
      },
    ],
  },
  {
    id: 'monument',
    title: t('Monumento oceánico'),
    other: t('guardián anciano esponja prismarina'),
    dim: 'overworld',
    gain: t('Esponjas, oro y prismarina'),
    gains: [t('Ocho bloques de oro en el centro.'), t('Una esponja mojada por cada guardián ancestral.'), t('Prismarina y linternas marinas.')],
    level: 2,
    levelWhy: t('Lo difícil es respirar y no perderte.'),
    stages: [
      {
        id: 'monument',
        title: t('El monumento'),
        places: [place('overworld', 'monument')],
        pack: [
          { item: 'water_breathing', amount: 3, why: t('Alargadas con redstone duran 8 minutos cada una.') },
          { item: 'iron_armor', why: t('O mejor: el rayo no se esquiva.') },
          { item: 'sword', why: t('Bajo el agua va mejor que el arco.') },
          { item: 'cobblestone', amount: 32, why: t('Tápate con un bloque y el rayo se corta.') },
          { item: 'pickaxe', why: t('Para el oro, al final.') },
          { item: 'food', amount: 32, why: t('Vas a recibir muchos golpes.') },
          { item: 'night_vision', amount: 2, help: true, why: t('Adentro casi no se ve.') },
          { item: 'water_helmet', help: true, why: t('Con Afinidad acuática, además, picas normal.') },
          { item: 'milk', help: true, why: t('Quita la fatiga, ya sin guardianes ancestrales.') },
        ],
        arrive: [t('Está en el océano profundo, con el techo en Y 56.')],
        steps: [
          t('Mata a los tres guardianes ancestrales: uno arriba y uno en cada ala.'),
          t('Ahora sí, pica: el oro está dentro de prismarina oscura.'),
          t('Busca la sala de esponjas. Se entra por el piso y no siempre hay.'),
        ],
        dangers: [
          t('Fatiga de extracción: con un guardián ancestral vivo casi no puedes picar. En Bedrock, si tomas leche te la vuelve a poner.'),
          t('El rayo de los guardianes alcanza 15 bloques.'),
          { text: t('Desde la 26.70 los guardianes pegan más fuerte.'), since: '26.70' },
        ],
      },
    ],
  },
  {
    id: 'mansion',
    title: t('Mansión del bosque'),
    other: t('tótem illagers evocador'),
    dim: 'overworld',
    since: '1.1',
    gain: t('Tótems de la inmortalidad'),
    gains: [
      t('Un tótem por cada evocador.'),
      t('Con suerte, una manzana dorada encantada.'),
      { text: t('Aliados (allays) presos en las celdas.'), since: '1.19' },
    ],
    level: 3,
    levelWhy: t('Suele quedar lejos y adentro pegan duro.'),
    stages: [
      {
        id: 'mansion',
        title: t('La mansión'),
        places: [place('overworld', 'mansion')],
        pack: [
          { item: 'diamond_armor', why: t('Con Protección: es lo que frena los colmillos.') },
          { item: 'sword', why: t('Para los pasillos.') },
          { item: 'bow', why: t('Dale al evocador desde lejos.') },
          { item: 'arrows', amount: 64, why: t('Hay más de un evocador.') },
          { item: 'torches', amount: 64, why: t('Está oscuro y también salen monstruos.') },
          { item: 'food', amount: 32, why: t('Es grande y tarda.') },
          { item: 'bed', why: t('Duerme cerca: si mueres, regresas ahí.') },
          { item: 'golden_apple', amount: 4, help: true, why: t('Para un cuarto lleno.') },
          { item: 'healing', amount: 2, help: true, why: t('Para un apuro.') },
        ],
        arrive: [t('Sale en bosques oscuros.'), t('Si llegas y no está, márcala “No existe” en el mapa y busca la siguiente.')],
        steps: [t('Ilumina cuarto por cuarto.'), t('Si ves un evocador, ve por él primero: llama a tres Vex cada vez.'), t('Los que venzas ya no vuelven a salir.')],
        dangers: [
          { text: t('Vindicador: su hacha quita 13 de vida en Normal, sin armadura.'), until: '1.18.29' },
          { text: t('Vindicador: su hacha quita 13 de vida en Normal, sin armadura, y te deja 5 segundos sin escudo.'), since: '1.18.30' },
          t('Colmillos del evocador: salen en línea; muévete de lado.'),
        ],
      },
    ],
  },
  {
    id: 'ancient_city',
    title: t('Ciudad antigua'),
    other: t('warden sculk sigilo'),
    dim: 'overworld',
    since: '1.19',
    experiment: '1.18.30',
    gain: t('Sigilo rápido y manzanas doradas encantadas'),
    gains: [t('Libros de Sigilo rápido: más o menos en uno de cada cuatro cofres.'), t('Manzanas doradas encantadas y fragmentos resonantes.')],
    level: 3,
    levelWhy: t('Tranquila si no haces ruido; si lo haces, no.'),
    team: t('Un grito le cuenta a todos los que estén a 16 bloques: vayan separados.'),
    stages: [
      {
        id: 'city',
        title: t('La ciudad'),
        places: [place('overworld', 'ancient_city')],
        pack: [
          { item: 'wool', amount: 64, why: t('Pisar lana no hace ruido.') },
          { item: 'pickaxe', why: t('Se llega excavando.') },
          { item: 'torches', amount: 32, why: t('La luz no llama al Guardia (Warden), pero ponerlas hace ruido: lejos de los sensores.') },
          { item: 'food', amount: 16, why: t('Agachado se avanza despacio.') },
          { item: 'night_vision', amount: 2, help: true, why: t('Para ver los sensores a tiempo.') },
          { item: 'swiftness', help: true, why: t('Para irte rápido si sale el Guardia.') },
        ],
        arrive: [t('El piso está en Y -51, casi siempre bajo montañas. Baja en escalera.')],
        steps: [
          t('Camina siempre agachado y no pises los sensores.'),
          t('Pon lana entre el sensor y el aullador para que no le avise.'),
          t('Nunca te pares sobre un aullador: grita aunque vayas agachado.'),
          t('Abrir un cofre hace ruido: que no haya un sensor a 8 bloques.'),
        ],
        dangers: [
          t('Al cuarto grito sale el Guardia. La cuenta baja uno cada 10 minutos: si van tres, aléjate y espera.'),
          t('No lo pelees: 500 de vida y 30 por golpe en Normal.'),
          t('Su rayo atraviesa paredes y armadura. También te huele, aunque vayas agachado: pon distancia. Se va si pasa un minuto sin notarte.'),
        ],
      },
    ],
  },
  {
    id: 'wither',
    title: t('Invocar al Wither'),
    other: t('estrella del Nether faro calaveras'),
    dim: 'overworld',
    gain: t('Estrella del Nether, para hacer un Faro'),
    gains: [t('Una estrella del Nether segura: con ella se hace el Faro.')],
    level: 3,
    levelWhy: t('En Bedrock es más duro que en Java: 300 de vida en Fácil, 450 en Normal y 600 en Difícil.'),
    stages: [
      {
        id: 'parts',
        title: t('Las piezas'),
        pack: [
          { item: 'wither_skull', amount: 3, shared: true, trip: 'fortress', why: t('La suelta uno de cada 40 esqueletos Wither; con Saqueo III, uno de cada 12.') },
          { item: 'soul_sand', amount: 4, shared: true, why: t('Para el cuerpo.'), places: [biome('nether', 'soul_sand_valley', { since: '1.16' })] },
        ],
        arrive: [],
        steps: [],
        dangers: [],
      },
      {
        id: 'fight',
        title: t('La pelea'),
        extra: true,
        pack: [
          { item: 'diamond_armor', why: t('Con Protección: explota tres veces.') },
          { item: 'bow', why: t('Para la primera mitad.') },
          { item: 'arrows', amount: 128, team: 64, why: t('Su vida no sube si van varios.') },
          { item: 'sword', why: t('Con Castigo, para la segunda mitad.') },
          { item: 'golden_apple', amount: 12, why: t('En Fácil bastan 6; en Difícil, 16.') },
          { item: 'food', amount: 32, why: t('La pelea es larga.') },
          { item: 'milk', amount: 2, why: t('Quita el efecto Wither.') },
          { item: 'strength', amount: 2, help: true, why: t('Para pegar de cerca.') },
          { item: 'healing', amount: 4, help: true, why: t('Arrojadiza: te cura y a él lo daña.') },
          { item: 'totem', help: true, trip: 'mansion', why: t('Llévalo en la mano.') },
        ],
        arrive: [t('Elige un llano lejos de tu casa: rompe casi todo.')],
        steps: [
          t('Arma una T de arena de almas y ponle las calaveras arriba, al último.'),
          t('Aléjate: a los 11 segundos explota.'),
          t('Flechas hasta la mitad, siempre de lejos: ahí explota otra vez.'),
          t('Desde ese momento las flechas no le hacen nada: ve con la espada.'),
          t('Aléjate en cuanto muera: explota de nuevo. Luego recoge la estrella.'),
        ],
        dangers: [t('Embiste y atraviesa casi todo, menos la obsidiana.'), t('En Normal y Difícil, a la mitad salen esqueletos Wither.')],
      },
    ],
  },
  {
    id: 'nether',
    title: t('Nether por primera vez'),
    other: t('obsidiana infierno'),
    dim: 'nether',
    gain: t('Cuarzo, atajos y el paso a las pociones'),
    gains: [t('Cuarzo y piedra luminosa.'), t('Atajos: un bloque allá son ocho aquí.'), t('De ahí sale lo de las pociones y lo del End.')],
    level: 2,
    levelWhy: t('Con hierro y sin prisa se puede.'),
    stages: [
      {
        id: 'portal',
        title: t('El primer viaje'),
        places: [place('overworld', 'ruined_portal', { since: '1.16' })],
        pack: [
          { item: 'obsidian', amount: 10, shared: true, why: t('Se saca con pico de diamante.') },
          { item: 'flint_and_steel', why: t('Prende el portal, y otra vez si un ghast lo apaga.') },
          { item: 'iron_armor', why: t('Completa, para los sustos.') },
          { item: 'gold_helmet', why: t('Una pieza de oro basta para que los piglins no te ataquen.') },
          { item: 'sword', why: t('Para lo que se acerque.') },
          { item: 'cobblestone', amount: 128, why: t('Tapa la lava y hace puentes.') },
          { item: 'food', amount: 16, why: t('Allá casi no hay.') },
          { item: 'bow', help: true, why: t('Para los ghasts.') },
          { item: 'arrows', amount: 32, help: true, why: t('Con pocas alcanza.') },
        ],
        arrive: [
          t('Marco de 4×5 sin esquinas, prendido por dentro.'),
          { text: t('Un portal en ruinas ya trae parte del marco, y su cofre puede tener obsidiana.'), since: '1.16' },
        ],
        steps: [t('Al llegar, encierra el portal con adoquín: aguanta a los ghasts.'), t('Anota dónde está: allá la brújula no sirve.')],
        dangers: [
          t('Lava por todos lados: no caves derecho hacia abajo.'),
          t('El agua se evapora y las camas explotan.'),
          { text: t('Abrir cofres o picar oro enoja a los piglins cercanos.'), since: '1.16' },
          t('No le pegues a un piglin zombificado: se te echan encima los demás.'),
        ],
      },
    ],
  },
  {
    id: 'fortress',
    title: t('Fortaleza del Nether'),
    other: t('Blaze varas verruga'),
    dim: 'nether',
    gain: t('Varas de Blaze, verrugas y calaveras'),
    gains: [t('Varas de Blaze: para pociones y ojos de Ender.'), t('Verrugas del Nether: la base de casi toda poción.'), t('Calaveras para invocar al Wither.')],
    level: 2,
    levelWhy: t('Los Blazes queman y casi no hay dónde taparse.'),
    team: t('Las 8 varas alcanzan para todos: el portal del End es uno solo.'),
    stages: [
      {
        id: 'fortress',
        title: t('La fortaleza'),
        places: [place('nether', 'fortress')],
        pack: [
          { item: 'iron_armor', why: t('O mejor.') },
          { item: 'gold_helmet', why: t('Para cruzar entre piglins.') },
          { item: 'sword', why: t('Con Saqueo caen más varas y calaveras.') },
          { item: 'shield', why: t('Agáchate y para las bolas de fuego.') },
          { item: 'cobblestone', amount: 64, why: t('Hace puentes y cierra pasillos.') },
          { item: 'food', amount: 16, why: t('Vas a estar un rato.') },
          { item: 'fire_resistance', amount: 2, help: true, why: t('Quita el fuego y la lava, no los golpes.') },
          { item: 'milk', help: true, why: t('Quita el efecto Wither.') },
        ],
        arrive: [t('Suele estar sobre lava: llega con bloques en la mano.')],
        steps: [
          t('Los Blazes salen de un generador al aire libre. La mitad deja vara, y solo si los matas tú.'),
          t('Junta 8: seis para los ojos de Ender, una para el puesto de destilado y una para su combustible.'),
          t('Las verrugas crecen junto a unas escaleras, en arena de almas. Llévate las dos.'),
        ],
        dangers: [t('Esqueletos Wither: no caben en un hueco de 2 de alto. Pégales desde ahí.'), t('Su golpe te va quitando vida por 10 segundos.')],
      },
    ],
  },
  {
    id: 'bastion',
    title: t('Bastión en ruinas'),
    other: t('netherita piglins trueque'),
    dim: 'nether',
    since: '1.16',
    gain: t('Bloques de oro y netherita'),
    gains: [
      { text: t('La mejora de inframundita, la del equipo de netherita: segura en el cofre del tesoro y 10 % en los demás.'), since: '1.20', experiment: '1.19.80' },
      t('Bloques de oro.'),
      t('Con suerte, netherita y el disco Pigstep.'),
    ],
    level: 3,
    levelWhy: t('Muchos piglins juntos y poco espacio.'),
    stages: [
      {
        id: 'bastion',
        title: t('El bastión'),
        places: [place('nether', 'bastion_remnant')],
        pack: [
          { item: 'diamond_armor', why: t('Tres piezas; la cuarta va de oro.') },
          { item: 'gold_helmet', why: t('Sin oro te atacan todos.') },
          { item: 'sword', why: t('Para cuando se acerquen.') },
          { item: 'bow', why: t('Para sacarlos de uno en uno.') },
          { item: 'arrows', amount: 64, why: t('Los brutos aguantan mucho.') },
          { item: 'cobblestone', amount: 64, why: t('Tápate antes de abrir un cofre.') },
          { item: 'food', amount: 32, why: t('Para recuperarte.') },
          { item: 'fire_resistance', amount: 2, help: true, why: t('Hay lava en la sala del tesoro.') },
          { item: 'golden_apple', amount: 4, help: true, why: t('Contra los brutos.') },
          { item: 'gold_ingot', amount: 32, help: true, why: t('Afuera, dáselos a los piglins: a veces dan perlas y pociones.') },
        ],
        arrive: [t('Hay cuatro tipos. El que trae sala del tesoro es el que más vale.'), t('No salen en los deltas de basalto.')],
        steps: [t('Rodéalo y ubica a los brutos antes de entrar.'), t('Sácalos de uno en uno con flechas.'), t('Encierra a los demás con bloques y abre los cofres.')],
        dangers: [
          { text: t('Piglin bruto: ataca aunque lleves oro. Tiene 50 de vida y no vuelve a salir.'), since: '1.16.20' },
          t('Abrir cofres o romper oro enoja a los piglins cercanos, aunque lleves oro.'),
        ],
      },
    ],
  },
  {
    id: 'end',
    title: t('El End y la dragona'),
    other: t('dragón ojo de Ender fortaleza'),
    dim: 'end',
    gain: t('Mucha experiencia y el paso a la Elytra'),
    gains: [t('12,000 puntos de experiencia la primera vez.'), t('El huevo de dragona.'), t('Se abre el paso a las ciudades del End.')],
    level: 3,
    levelWhy: t('Sin los cristales, la pelea se vuelve manejable.'),
    team: t('Los 12 ojos son del portal, no de cada quien. Repártanse las torres.'),
    stages: [
      {
        id: 'eyes',
        title: t('Los ojos de Ender'),
        pack: [
          { item: 'blaze_rod', amount: 6, shared: true, trip: 'fortress', why: t('Cada una da 2 polvos.') },
          {
            item: 'ender_pearl',
            amount: 12,
            shared: true,
            why: t('La mitad de los Enderman deja una.'),
            places: [biome('nether', 'warped_forest', { since: '1.16' })],
          },
        ],
        arrive: [t('Cada ojo: una perla y un polvo de Blaze. El portal lleva 12.')],
        steps: [],
        dangers: [],
      },
      {
        id: 'stronghold',
        title: t('La fortaleza'),
        places: [place('overworld', 'stronghold')],
        pack: [
          { item: 'ender_eye', amount: 12, shared: true, why: t('Uno por marco; a veces alguno ya trae el suyo.') },
          { item: 'pickaxe', why: t('Está bajo tierra.') },
          { item: 'torches', amount: 64, why: t('Es un laberinto: marca por dónde pasaste.') },
          { item: 'bed', why: t('Duerme cerca del portal: si mueres, regresas ahí.') },
        ],
        arrive: [t('Baja en escalera en el punto del mapa, hasta dar con ladrillos de piedra.')],
        steps: [t('Rompe el generador de peces plateados de la sala del portal.'), t('Pon los ojos y el portal se abre.'), t('Salta con lo de la pelea encima: solo sales si la vences o si mueres.')],
        dangers: [],
      },
      {
        id: 'dragon',
        title: t('La dragona'),
        pack: [
          { item: 'diamond_armor', why: t('Con Caída de pluma en las botas.') },
          { item: 'bow', why: t('Para los cristales y para ella.') },
          { item: 'arrows', amount: 128, team: 64, why: t('Son 10 cristales y vuela mucho.') },
          { item: 'sword', why: t('Para cuando se posa.') },
          { item: 'cobblestone', amount: 64, why: t('Para subir a las torres con reja.') },
          { item: 'pickaxe', why: t('Para romper la reja.') },
          { item: 'water_bucket', why: t('Frena caídas y espanta a los Enderman.') },
          { item: 'food', amount: 32, why: t('La pelea es larga.') },
          { item: 'slow_falling', amount: 2, help: true, why: t('Te avienta muy alto.') },
          { item: 'golden_apple', amount: 4, help: true, why: t('Para un apuro.') },
          { item: 'carved_pumpkin', help: true, why: t('Puesta, los Enderman no se enojan si los miras.') },
        ],
        arrive: [],
        steps: [
          t('Rompe los cristales desde lejos: la curan y explotan. Dos tienen reja.'),
          t('Dispárale mientras vuela.'),
          { text: t('Cuando se posa en el centro, pégale en la cabeza con la espada.'), until: '26.39' },
          { text: t('Cuando se posa en el centro, pégale en la cabeza con la espada: las flechas le rebotan.'), since: '26.40' },
        ],
        dangers: [t('Aliento morado: sal de la nube.'), t('No mires a los ojos a los Enderman.'), t('Pelea lejos de la orilla: el vacío no perdona.')],
      },
    ],
  },
  {
    id: 'end_city',
    title: t('Ciudad del End'),
    other: t('élitros alas shulker'),
    dim: 'end',
    gain: t('Elytra y cajas de Shulker'),
    gains: [t('Elytra, para planear: una por barco.'), t('Corazas de Shulker: con dos y un cofre haces una caja.'), t('Equipo de hierro y diamante ya encantado.')],
    level: 3,
    levelWhy: t('El riesgo no son los golpes, es caer al vacío.'),
    team: t('Cada barco trae una sola Elytra: busquen uno por persona.'),
    stages: [
      {
        id: 'city',
        title: t('La ciudad'),
        after: 'end',
        places: [place('end', 'end_city', { want: 'ship' })],
        pack: [
          { item: 'ender_pearl', amount: 16, why: t('Una abre el paso; las demás, para saltar entre islas.') },
          { item: 'cobblestone', amount: 128, why: t('Para puentes.') },
          { item: 'diamond_armor', why: t('Con Caída de pluma en las botas.') },
          { item: 'sword', why: t('Pégale al Shulker cuando se abre.') },
          { item: 'bow', why: t('Para los que quedan lejos.') },
          { item: 'arrows', amount: 64, why: t('Cada torre tiene varios Shulkers.') },
          { item: 'food', amount: 32, why: t('Allá no hay nada de comer.') },
          { item: 'slow_falling', amount: 2, help: true, why: t('Por si se te acaba la levitación muy alto.') },
          { item: 'water_bucket', help: true, why: t('También frena una caída.') },
          { item: 'ender_chest', help: true, why: t('Guarda ahí la Elytra apenas la tengas.') },
        ],
        arrive: [
          t('Al vencer a la dragona sale una puerta chica en el aire, a unos 96 bloques del centro y en Y 75.'),
          t('Lánzale una perla y sales en las islas de afuera.'),
        ],
        steps: [t('Busca una ciudad con barco: flota a un lado y no todas lo tienen.'), t('Sube la torre y cruza al barco. La Elytra está en un marco, junto a dos cofres.')],
        dangers: [t('Las balas de Shulker te hacen flotar 10 segundos. En Bedrock flotas aunque pares el golpe con el escudo.'), t('Los Enderman andan por todos lados: no los mires.')],
      },
    ],
  },
]));

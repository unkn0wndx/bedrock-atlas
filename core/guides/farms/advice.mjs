// Lo que la guía de granjas explica de cada una: los pasos, lo que cambia con la versión del mundo y qué
// revisar si no funciona. Los datos están en data.mjs y los planos en plans.mjs. Fuentes:
// docs/guides/farms.md.

import { perLanguage, t } from '../../i18n/index.mjs';
import { inVersion } from '../version.mjs';
import { farmById } from './data.mjs';

/** @typedef {{ title: string, text: string, plan?: string }} Step  plan: el plano donde se ve (PLANS) */

const atLeast = (version, since) => inVersion({ since }, version);
/** ¿La versión está entre esas dos? La última no cuenta. */
const between = (version, since, until) => atLeast(version, since) && !atLeast(version, until);

/** @type {() => Record<import('./data.mjs').FarmId, readonly Step[]>} */
export const STEPS = perLanguage(() => Object.freeze({
  gunpowder: [
    { title: t('Sube.'), text: t('Haz una torre con escaleras de mano. La plataforma donde te paras va a 46 bloques del suelo si tu distancia de simulación es 4, a 98 si es 6 y a 130 si es 8 o más. Así no aparecen monstruos abajo.') },
    { title: t('Pon el cofre.'), text: t('El cofre doble, las 4 tolvas detrás y las 4 losas encima de las tolvas.'), plan: 'hoppers' },
    { title: t('Sube el tubo.'), text: t('2 × 2 por dentro y 23 de alto, contando las tolvas. Así caen 21 bloques y medio y les queda un corazón: ni más alto ni más bajo. Deja el hueco para pegar y los cristales.'), plan: 'chest' },
    { title: t('Haz los 4 canales.'), text: t('Pon el agua en las puntas y revisa que llegue al hoyo.'), plan: 'canals' },
    { title: t('Haz el primer piso.'), text: t('Pon las trampillas de la cruz y ábrelas todas. Luego las 36 del piso, cerradas, y la pared de 2 de alto.'), plan: 'floor' },
    { title: t('Ponle techo.'), text: t('El techo es el piso de arriba. Pega los botones por debajo, agachado, sin que falte ninguno.'), plan: 'ceiling' },
    { title: t('Pruébala antes de seguir.'), text: t('Quita las antorchas de adentro, baja y espera 10 minutos. Deben caer solo creepers. Si es así, haz el segundo piso.') },
    { title: t('Ilumina el techo de hasta arriba.'), text: t('Con antorchas o losas, para que no aparezca nada encima.'), plan: 'side' },
    { title: t('Remátalos.'), text: t('Un golpe por el hueco basta. No los dejes juntarse: si te ven de cerca, explotan.'), plan: 'chest' },
  ],
  iron: [
    { title: t('Cava un pozo de 5 × 5.'), text: t('De 9 bloques de fondo. Si topas con una cueva, rellénala: ahí también pueden salir gólems.') },
    { title: t('Pon las camas.'), text: t('10 sobre bloques, en la segunda capa. Quita los bloques de abajo y pon las otras 10. Rellena la fila de en medio.'), plan: 'beds-low' },
    { title: t('Tápalas y ensancha.'), text: t('Cubre las camas con bloques. De ahí para arriba, abre el pozo a 9 × 9.'), plan: 'room-floor' },
    { title: t('Pon las 20 mesas de arquería.'), text: t('4 en el piso y 16 en las paredes.'), plan: 'room' },
    { title: t('Baja a 2 aldeanos.'), text: t('En bote, con correa o en vagoneta. Espera a que los dos suelten partículas verdes: ya tienen cama y trabajo.') },
    { title: t('Críalos hasta tener 20.'), text: t('Lánzales pan o zanahorias. Si salen de más, saca a los que sobren: con uno solo sin cama no sale ningún gólem.') },
    { title: t('Ciérralo.'), text: t('Pon las antorchas y tapa el cuarto con la plataforma de 9 × 9.'), plan: 'platform' },
    { title: t('Pon el cofre, la tolva y la lava.'), text: t('En una esquina: el cofre doble en la pared, los cristales encima y la tolva. Arriba, los 3 letreros y al final la lava.'), plan: 'lava' },
    { title: t('Echa el agua.'), text: t('Desde la esquina contraria y por las dos orillas que salen de ella.'), plan: 'water' },
    { title: t('Espera un día del juego.'), text: t('Primero tienen que trabajar 3 de cada 4 aldeanos. Para sacar el hierro, cava desde el pasto hasta el cofre.') },
  ],
  slime: [
    { title: t('Encuentra un chunk de slimes.'), text: t('El mapa te dice cuál es el más cercano. Marca sus cuatro esquinas: una fila afuera no da nada.') },
    { title: t('Baja por afuera.'), text: t('Haz la bajada con escaleras de mano a 4 bloques de una orilla del chunk, hasta Y 33. A la altura de Y 37, abre un pasillo hacia el chunk.'), plan: 'room' },
    { title: t('Vacía el cuarto.'), text: t('16 × 16 y 3 de alto: el piso en Y 36 y el techo en Y 40. Pon antorchas. Los slimes salen aunque haya luz; los demás monstruos, no.'), plan: 'room' },
    { title: t('Ilumina las cuevas de alrededor.'), text: t('Es lo que más ayuda. Los monstruos que salen ahí ocupan el lugar de tus slimes.') },
    { title: t('Pruébalo antes de seguir.'), text: t('Sube a la superficie y espera 10 minutos. Si hay slimes, ya puedes usar la granja: baja, mátalos con espada y te dan experiencia.') },
    { title: t('Haz el foso.'), text: t('3 × 4, pegado a la pared y 4 de hondo. Pon el cofre, las 12 tolvas y encima las 12 fogatas.'), plan: 'hoppers' },
    { title: t('Encierra al gólem.'), text: t('En un cuartito detrás del foso, con una valla de 2 de alto. Arma los 4 bloques de hierro en forma de T y al final pon la calabaza. Los slimes van por él y caen.'), plan: 'room' },
    { title: t('Tapa las salidas.'), text: t('Cierra la entrada del cuarto con cristal: los slimes trepan las escaleras de mano.') },
    { title: t('¿Quieres más?'), text: t('Haz otro cuarto debajo, uno cada 4 bloques, con su gólem. Todos dan al mismo foso: baja las tolvas y las fogatas para que queden debajo del último cuarto. En la prueba de la 26.71, con 3 pisos fueron casi 400 bolas en 10 minutos.') },
  ],
  xp: [
    { title: t('Apaga el generador.'), text: t('Ponle una antorcha a un lado y llena el cuarto de luz. Cuidado al quitarla después: es fácil romper el generador.') },
    { title: t('Agranda el cuarto.'), text: t('A 9 × 9 y 7 de alto, con el generador justo en el centro. Encima de él pon 3 bloques, hasta el techo, para que nadie se pare ahí.'), plan: 'side' },
    { title: t('Haz la zanja.'), text: t('Toda la fila de enfrente, 2 bloques más abajo que el piso. Si es menos honda, se regresan.'), plan: 'room' },
    { title: t('Haz el canal y el pozo.'), text: t('Desde el centro de la zanja: un canal de 1 de ancho, 2 de alto y 3 de largo. Luego un pozo de 7 bloques.'), plan: 'side' },
    { title: t('Haz el cuarto de abajo.'), text: t('Al fondo del pozo: cofre, tolva encima y un letrero encima de la tolva. Junto al letrero, la trampilla cerrada.'), plan: 'kill' },
    { title: t('Echa el agua.'), text: t('9 cubetas en la fila del fondo y una en cada punta de la zanja.'), plan: 'room' },
    { title: t('Apaga la luz.'), text: t('Tapa por donde entre luz, quita todas las antorchas y sal. Con una sola que quede, no aparece nada.') },
    { title: t('Baja y pega por la trampilla.'), text: t('De pie, sin agacharte. No dejes que se junten 6: el generador se detiene.'), plan: 'kill' },
  ],
  drop: [
    { title: t('Apaga el generador.'), text: t('Llena el cuarto de antorchas y ponle una losa encima al generador. Cuidado al quitar las antorchas después: es fácil romperlo.') },
    { title: t('Agranda el cuarto.'), text: t('A 9 × 9, con 2 bloques libres arriba del generador y 2 abajo. Tapa las cuevas que se abran.'), plan: 'room' },
    { title: t('Haz la zanja y el túnel.'), text: t('La zanja, en la fila de enfrente. El túnel sale de una de sus puntas: 1 de ancho, 3 de alto y 3 de largo.'), plan: 'side' },
    { title: t('Pon la valla y los letreros.'), text: t('Antes de echar agua. La valla va metida en el piso, y sirve de escaloncito para que suban al elevador. Los letreros detienen el agua.'), plan: 'side' },
    { title: t('Cava la columna.'), text: t('Sube con andamios. Arriba abre el pasillo de 2 de alto y baja el pozo de 1 × 1. Pon el tercer letrero en la boca del pozo.'), plan: 'side' },
    { title: t('Mide la caída.'), text: t('Cuenta 21 bloques y medio del piso del pasillo a la losa. Es lo más importante: 23 los mata.'), plan: 'side' },
    { title: t('Llena la columna.'), text: t('Echa una cubeta en lo más alto y siembra alga desde abajo hasta arriba: así toda el agua queda como fuente. Luego rómpela.') },
    { title: t('Al final, la arena de almas.'), text: t('Ponla en lugar del bloque de abajo de la columna. En Bedrock el alga no se puede sembrar encima de ella, por eso va al último.'), plan: 'side' },
    { title: t('Haz el cuarto de abajo.'), text: t('Tolva, losa encima y cofre doble a un lado. Deja medio bloque para pegar.'), plan: 'kill' },
    { title: t('Echa el agua del cuarto.'), text: t('9 cubetas en la fila del fondo y 2 en la zanja, una en cada punta.'), plan: 'room' },
    { title: t('Apaga la luz y pruébala.'), text: t('Quita todas las antorchas, tapa la salida y baja. Si mueren solos, baja 1 bloque el pasillo de arriba. Si aguantan más de un golpe, vuelve a contar la caída.') },
  ],
  spider: [
    { title: t('Apaga el generador.'), text: t('Ponle una antorcha en cada lado y una losa encima. Cuidado al quitar las antorchas después: es fácil romper el generador.') },
    { title: t('Agranda el cuarto.'), text: t('A 9 × 9, con 4 bloques libres arriba del generador y 2 abajo. Tapa las cuevas que se abran.'), plan: 'side' },
    { title: t('Echa el agua del cuarto.'), text: t('Elige la pared del túnel. Pon una cubeta en cada esquina de la pared contraria y baja 1 bloque los 25 que quedaron secos.'), plan: 'room' },
    { title: t('Haz el túnel.'), text: t('Desde el centro de la pared: 3 de ancho, 2 de alto y 10 de largo. Los últimos 4 bloques, 1 más abajo.'), plan: 'side' },
    { title: t('Pon el cofre y las tolvas.'), text: t('El cofre doble en la segunda fila de la parte honda. Las tolvas, agachado para que apunten al cofre.'), plan: 'hoppers' },
    { title: t('Cierra el paso.'), text: t('Encima del cofre deja 1 bloque de aire y pon 3 bloques. Debajo de ellos pega las 3 trampillas.'), plan: 'side' },
    { title: t('Abre una salida.'), text: t('Un pasillo a un lado del cuarto, para poder salir cuando termines adentro.') },
    { title: t('Techo, puertas y agua del túnel.'), text: t('Las 21 losas pegadas arriba. A la entrada, 3 puertas de valla abiertas y, detrás, una cubeta pegada a cada pared.'), plan: 'tunnel' },
    { title: t('Quita los 9 del borde.'), text: t('Son los que están debajo de la última agua del cuarto. Sin este paso, el agua no llega al túnel.'), plan: 'room' },
    { title: t('Apaga la luz.'), text: t('Quita todas las antorchas, sal y tapa el pasillo. Con una sola que quede, no aparece nada.') },
    { title: t('Pega por el hueco.'), text: t('Frente al cofre. Si te alcanzan, da un paso atrás. No dejes de pegar: con 6 cerca del generador, se detiene.'), plan: 'side' },
  ],
  cane: [
    { title: t('Pon las tolvas.'), text: t('8 en fila hacia el cofre doble, a ras de tierra.'), plan: 'hoppers' },
    { title: t('Encima, el lodo.'), text: t('La tolva recoge a través de él porque es un poco más bajo que un bloque.'), plan: 'ground' },
    { title: t('Detrás del lodo, el agua.'), text: t('Una fila de 8. Tápala con bloques: la caña crece igual.'), plan: 'ground' },
    { title: t('Pon pistones y observadores.'), text: t('Sobre los bloques, los pistones hacia la caña. Sobre los pistones, los observadores, con la cara hacia la caña.'), plan: 'side' },
    { title: t('Conéctalos.'), text: t('Detrás de cada pistón, un bloque. Encima, el polvo de redstone, pegado a la espalda del observador.'), plan: 'side' },
    { title: t('Siembra y cierra.'), text: t('Una caña en cada lodo y cristal al frente, para que nada se salga.'), plan: 'side' },
    { title: t('Pruébala.'), text: t('Pon a mano una segunda y una tercera caña encima de una planta. Los pistones deben cortarla y la caña debe llegar al cofre.') },
  ],
}));

/**
 * Lo que hay que saber si el mundo es de otra versión. Vacío: el diseño sirve tal cual.
 * @param {import('./data.mjs').FarmId} id
 * @param {string} version
 * @returns {string[]}
 */
export function versionWarnings(id, version) {
  const farm = farmById(id);
  if (id === 'cane') return atLeast(version, farm.since) ? [] : [t('En tu versión el lodo no sirve para esto: la tolva no recoge a través de él. Usa tierra y, por debajo, una vagoneta con tolva.')];
  if ((id === 'spider' || id === 'drop') && !atLeast(version, farm.since)) return [t('No encontramos a nadie que muestre este diseño antes de la {version}. Puede que en tu versión no funcione.', { version: farm.since })];
  if (!atLeast(version, farm.since)) return [t('Este diseño es para la {version} o más nueva. En tu versión las reglas eran otras y no va a funcionar bien.', { version: farm.since })];
  if (id === 'gunpowder' && !atLeast(version, '1.21.60')) return [t('Antes de la 1.21.60 tampoco salen creepers en los manglares.')];
  if (id === 'iron' && !atLeast(version, '26.50')) return [t('Antes de la 26.50, las tolvas fallaban en el borde de un chunk. Pon la tuya más adentro.')];
  if (id === 'slime' && !atLeast(version, '1.18')) return [t('Antes de la 1.18 los demás monstruos salían con luz de 7 o menos. Pon más antorchas en el cuarto.')];
  if (id === 'xp' && between(version, '1.17.30', '1.18.10')) return [t('En tu versión los generadores a veces se apagan. Si pasa, sal del mundo y vuelve a entrar. Se corrigió en la 1.18.10.')];
  return [];
}

/** Qué revisar si no funciona. @type {() => Record<import('./data.mjs').FarmId, readonly { problem: string, fix: string }[]>} */
export const TROUBLES = perLanguage(() => Object.freeze({
  gunpowder: [
    { problem: t('No cae nada'), fix: t('Revisa que no estés en Pacífico, que adentro no haya luz y que la torre tenga la altura que pide tu distancia de simulación.') },
    { problem: t('Caen zombis o esqueletos'), fix: t('Falta un botón en el techo. Con un solo hueco aparecen ahí.') },
    { problem: t('Caen arañas'), fix: t('Falta una trampilla en el piso, o no están a 3 bloques una de otra.') },
    { problem: t('Aparecen, pero no caen'), fix: t('Las trampillas de la cruz están cerradas.') },
    { problem: t('Al principio daba más'), fix: t('Hay monstruos en otro lado ocupando el lugar. Pon el juego en Pacífico y regrésalo. Ojo: también borra a otros monstruos que tengas guardados.') },
  ],
  iron: [
    { problem: t('No sale ningún gólem'), fix: t('Cuenta: 20 camas y 20 aldeanos con oficio. Si sobra uno o falta una cama, no sale nada.') },
    { problem: t('Salía y dejó de salir'), fix: t('Hay un gólem vivo en una cueva cercana y ya llenó el cupo. Búscalo abajo y a los lados, y rellena.') },
    { problem: t('Aparecen afuera de la plataforma'), fix: t('El centro de la aldea se movió. Quita camas, campanas y bloques de trabajo ajenos. Si sigue, rompe las 20 camas y ponlas otra vez.') },
    { problem: t('Salen gatos'), fix: t('Es normal en una aldea. Domestica 5 y déjalos en el cuarto: así ya no salen más.') },
    { problem: t('Se detiene cuando me voy'), fix: t('Tienes que estar a menos de 64 bloques.') },
  ],
  slime: [
    { problem: t('No hay ni uno'), fix: t('Revisa las esquinas del chunk, que el cuarto mida 3 de alto y que no estés en Pacífico.') },
    { problem: t('Salen muy pocos'), fix: t('Faltan cuevas por iluminar, sobre todo a menos de 44 bloques de donde esperas.') },
    { problem: t('Bajo y ya no están'), fix: t('Te alejaste demasiado. Con distancia de simulación 4 desaparecen a más de 44 bloques.') },
    { problem: t('Otra página dice otro chunk'), fix: t('Está en modo Java. En Bedrock los chunks de slimes son los mismos en todos los mundos.') },
    { problem: t('Con las horas da menos'), fix: t('Hay monstruos que recogieron algo y ya no desaparecen. Pon el juego en Pacífico y regrésalo. Ojo: también borra a otros monstruos que tengas guardados.') },
  ],
  xp: [
    { problem: t('No aparece nada'), fix: t('Quedó una antorcha o entra luz. También revisa que no estés en Pacífico.') },
    { problem: t('Se detiene a cada rato'), fix: t('Hay 6 o más cerca del generador. Revisa que el agua los saque a todos y tapa las cuevas de alrededor.') },
    { problem: t('Se quedan arriba del generador'), fix: t('Faltan los 3 bloques de encima, hasta el techo.') },
    { problem: t('Se salen los zombis bebé'), fix: t('Caben por un hueco de 1 bloque. Pon una losa en la trampilla y deja solo medio bloque.') },
    { problem: t('Los mata la lava y no me da experiencia'), fix: t('Solo da experiencia si el último golpe es tuyo. Quita la lava.') },
  ],
  drop: [
    { problem: t('No aparece nada'), fix: t('Quedó una antorcha, entra luz o te paraste a más de 16 bloques del generador. También revisa que no estés en Pacífico.') },
    { problem: t('Mueren solos'), fix: t('Caen de más. Baja 1 bloque el pasillo de arriba, con su agua. No subas la losa: taparías el hueco para pegar.') },
    { problem: t('Llegan con mucha vida'), fix: t('Caen de menos, o hay agua donde caen. Ahí todo tiene que estar seco.') },
    { problem: t('No suben'), fix: t('Un bloque de la columna no es fuente. Quita la arena de almas, vuelve a sembrar el alga de abajo hasta arriba y pon la arena otra vez al final.') },
    { problem: t('Se juntan en la entrada del elevador'), fix: t('Falta la valla del piso: sin ese escaloncito no suben.') },
    { problem: t('Salen ahogados'), fix: t('Se atoraron más de 45 segundos bajo el agua. Busca dónde se detienen.') },
  ],
  spider: [
    { problem: t('No aparece nada'), fix: t('Quedó una antorcha o entra luz. También revisa que no estés en Pacífico.') },
    { problem: t('El agua no llega al túnel'), fix: t('Faltó quitar alguno de los 9 bloques del borde.') },
    { problem: t('Se detienen antes del túnel'), fix: t('Una puerta de valla está cerrada, o falta una de las dos cubetas de atrás.') },
    { problem: t('Se quedan arriba del generador'), fix: t('Falta la losa de encima.') },
    { problem: t('Se atora el hueco'), fix: t('Llegó un esqueleto o un ahogado. Mátalo con arco, o aléjate y regresa. Nadie ha mostrado una solución definitiva.') },
    { problem: t('No llega nada al cofre'), fix: t('Una tolva apunta al piso. Rómpela y ponla agachado, mirando al cofre.') },
  ],
  cane: [
    { problem: t('No crece'), fix: t('El agua tiene que tocar el lodo de lado, no por debajo ni en diagonal.') },
    { problem: t('Crece y no se corta'), fix: t('El observador está al revés: la cara va hacia la caña, y el polvo de redstone, a su espalda.') },
    { problem: t('Se corta, pero no llega al cofre'), fix: t('Revisa que cada tolva apunte a la siguiente y que el frente esté cerrado.') },
    { problem: t('Da muy poco'), fix: t('Así es en Bedrock: crece 3 veces más lento que en Java. Agrega más columnas.') },
  ],
}));

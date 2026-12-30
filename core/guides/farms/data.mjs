// Las granjas de la guía: qué da cada una, qué tan estable es, qué lleva y dónde va. Los planos están en
// plans.mjs y los pasos, en advice.mjs. Fuentes y lo que falta confirmar: docs/guides/farms.md.

import { perLanguage, t } from '../../i18n/index.mjs';

/** @typedef {'gunpowder'|'iron'|'slime'|'xp'|'drop'|'spider'|'cane'} FarmId */

/**
 * A cuántos bloques del jugador pueden aparecer los monstruos. Con simulación 4 no pasan de 44; con más,
 * llegan hasta 128.
 */
export const SPAWN_RANGE = Object.freeze({ min: 24, max: 44, farMax: 128 });
/** A cuántos bloques del jugador sigue prendido un generador. */
export const SPAWNER_RANGE = 16;
/** Los slimes aparecen con los pies en esta altura o más abajo. */
export const SLIME_TOP_Y = 39;
/**
 * Cuánto caen, del piso del pasillo a la losa, y con cuánta vida quedan: 2 puntos son un corazón. Es igual
 * para zombis y esqueletos.
 */
export const DROP_BLOCKS = Object.freeze({ best: 21.5, deadly: 23 });
/** Camas y aldeanos para que salga un gólem, y cada cuántos aldeanos cabe otro. */
export const GOLEM_RULES = Object.freeze({ beds: 20, villagers: 10, perGolem: 10 });

/**
 * @typedef {object} Material
 * @property {string} id       también el de su dibujo en ui/src/screens/guides/farms/icons.mjs
 * @property {string} label
 * @property {number|string} [amount]
 * @property {string} [note]
 */

/**
 * @typedef {object} Farm
 * @property {FarmId} id
 * @property {string} label
 * @property {string} gives      qué da, en una frase corta
 * @property {string} since      desde qué versión sirve este diseño
 * @property {'solid'|'watch'} holds  solid: usa reglas básicas del juego; watch: depende de un detalle que
 *   ya cambió o puede cambiar
 * @property {string} why        por qué se le puso eso
 * @property {string} rate       cuánto da, y si alguien lo midió
 * @property {string} tested     hasta qué versión se vio funcionando
 * @property {string} where      dónde hacerla
 * @property {string} stand      dónde te paras
 * @property {{ kind: 'structure'|'biome', id: string, dim: 'overworld', want?: string }[]} places  qué buscar en el mapa
 * @property {{ label: string, text: string, rows?: { label: string, text: string }[] }[]} [extra]  lo que solo
 *   aplica a esta granja
 * @property {string} [tool]     la herramienta del mapa que la encuentra (ui/src/map/map-tools.mjs)
 * @property {Material[]} materials
 * @property {string} other      otras palabras para el buscador
 */

/** @type {() => readonly Farm[]} */
export const FARMS = perLanguage(() => Object.freeze([
  {
    id: 'gunpowder',
    label: t('Pólvora con creepers'),
    gives: t('Pólvora para cohetes y TNT'),
    since: '1.21',
    holds: 'watch',
    why: t('Separa a los creepers por su tamaño. Ese filtro se descompuso por un error en la 1.18.30 y en la 1.20.30, y lo arreglaron en días. La 1.21 sí obligó a cambiar el diseño: este ya es el nuevo.'),
    rate: t('Cada creeper suelta de 0 a 2, y hasta 5 con Saqueo III. Nadie ha publicado cuánto da por hora con 2 pisos; con más pisos da más.'),
    tested: t('Hay granjas con este filtro hechas en Bedrock en 2026, en la 26.30 y en la 26.71.'),
    where: t('En el cielo, sobre el océano o un terreno plano. Nunca sobre un río, llanuras nevadas ni campos de champiñones: ahí no salen creepers.'),
    stand: t('Junto al cofre. El primer piso te queda a 25 bloques: más cerca no aparecen.'),
    places: [{ kind: 'biome', id: 'ocean', dim: 'overworld' }],
    materials: [
      { id: 'solid', label: t('Bloques sólidos'), amount: t('unas 30 pilas'), note: t('Piedra lisa o tablones. Con piedra normal aparecen murciélagos.') },
      { id: 'trapdoor', label: t('Trampillas de madera'), amount: 200, note: t('100 por piso') },
      { id: 'button', label: t('Botones'), amount: 512, note: t('256 por piso') },
      { id: 'ladder', label: t('Escaleras de mano'), note: t('Una por cada bloque que subas') },
      { id: 'hopper', label: t('Tolvas'), amount: 4 },
      { id: 'chest', label: t('Cofres'), amount: 2 },
      { id: 'slab', label: t('Losas'), amount: 4 },
      { id: 'glass', label: t('Cristal'), amount: 4 },
      { id: 'water_bucket', label: t('Cubetas con agua'), amount: 2, note: t('Llénalas en una fuente infinita: van 8') },
      { id: 'torch', label: t('Antorchas'), amount: 6 },
      { id: 'sword', label: t('Espada'), note: t('Mejor con Saqueo III') },
    ],
    other: 'creeper gunpowder creeper farm cohetes tnt mob farm monstruos polvora',
  },
  {
    id: 'iron',
    label: t('Hierro con aldeanos'),
    gives: t('Lingotes de hierro y amapolas'),
    since: '1.16',
    holds: 'watch',
    why: t('Las reglas son las mismas desde la 1.16. El riesgo: los aldeanos toman camas a las que no pueden llegar, y eso está reportado como error. Si algún día lo corrigen, casi todas las granjas de hierro cambiarían.'),
    rate: t('Las granjas de este tipo dan entre 240 y 400 lingotes por hora. De este pozo en especial no hay una medición publicada.'),
    tested: t('Este mismo pozo se ve funcionando en un video de Bedrock de septiembre de 2026, con la 26.50.'),
    where: t('A más de 100 bloques de cualquier aldea, cama, campana o bloque de trabajo que no sea de la granja.'),
    stand: t('Cerca, a menos de 64 bloques. Si te vas al Nether o al End, se detiene.'),
    places: [{ kind: 'structure', id: 'village', dim: 'overworld' }],
    materials: [
      { id: 'bed', label: t('Camas'), amount: 20, note: t('Exactas') },
      { id: 'fletching_table', label: t('Mesas de arquería'), amount: 20 },
      { id: 'villager', label: t('Aldeanos'), amount: 2, note: t('Se crían ahí hasta tener 20. Que ninguno sea simplón, los de túnica verde.') },
      { id: 'bread', label: t('Pan'), amount: 108, note: t('O 432 zanahorias o papas, para 18 crías') },
      { id: 'hopper', label: t('Tolva'), amount: 1 },
      { id: 'chest', label: t('Cofres'), amount: 2 },
      { id: 'glass', label: t('Cristal'), amount: 2 },
      { id: 'sign', label: t('Letreros'), amount: 3 },
      { id: 'lava_bucket', label: t('Cubeta con lava'), amount: 1 },
      { id: 'water_bucket', label: t('Cubetas con agua'), amount: 2, note: t('Llénalas en una fuente infinita: van 17') },
      { id: 'torch', label: t('Antorchas'), amount: 4 },
      { id: 'solid', label: t('Bloques sólidos'), amount: t('unas 3 pilas') },
    ],
    other: 'iron golem farm golem lingotes aldea',
  },
  {
    id: 'slime',
    label: t('Slimes'),
    gives: t('Bolas de slime para pistones adhesivos y correas'),
    since: '1.16',
    holds: 'solid',
    why: t('Usa la regla básica de los chunks de slimes, que no ha cambiado en un mundo normal. Con 3 de alto tampoco le afectó la 1.19.60, que dejó sin slimes los cuartos de 2.'),
    rate: t('En una prueba de la 26.71, un cuarto así, con otro foso, dio 224 bolas en 10 minutos. Con las cuevas de alrededor a oscuras, solo 16.'),
    tested: t('El cuarto con el gólem se probó en la 26.71. El foso con fogatas es de tutoriales de la 1.20 y la 1.21.'),
    where: t('En un chunk de slimes, con el piso en Y 38 o menos. Que no quede debajo de un río ni de campos de champiñones, ni dentro de la Oscuridad profunda.'),
    stand: t('En la superficie, justo encima, entre Y 61 y Y 79. Más cerca no aparecen; más lejos, desaparecen.'),
    places: [],
    tool: 'slime',
    materials: [
      { id: 'pickaxe', label: t('Pico'), note: t('Son 768 bloques: llévate más de uno') },
      { id: 'torch', label: t('Antorchas'), amount: t('4 y muchas más'), note: t('Las demás, para las cuevas de alrededor') },
      { id: 'iron_block', label: t('Bloques de hierro'), amount: 4, note: t('Para el gólem') },
      { id: 'carved_pumpkin', label: t('Calabaza tallada'), amount: 1, note: t('Sin tallar no sirve') },
      { id: 'fence', label: t('Vallas'), amount: 6 },
      { id: 'hopper', label: t('Tolvas'), amount: 12 },
      { id: 'campfire', label: t('Fogatas'), amount: 12 },
      { id: 'chest', label: t('Cofres'), amount: 2 },
      { id: 'glass', label: t('Cristal'), amount: 4 },
      { id: 'ladder', label: t('Escaleras de mano'), note: t('Una por cada bloque que bajes') },
    ],
    other: 'slime farm bolas limo slimeball piston pegajoso',
  },
  {
    id: 'xp',
    label: t('Zombis o esqueletos, sin caída'),
    gives: t('Experiencia, huesos y flechas, o carne podrida'),
    since: '1.16',
    holds: 'solid',
    why: t('Solo usa agua y un generador, y no depende del daño por caída. Es la más fácil, pero hay que darles 3 golpes o más. Entre la 1.17.30 y la 1.18.2 los generadores se apagaban, pero fue un error del juego y ya se corrigió.'),
    rate: t('Unos 320 esqueletos por hora, medidos en la 26.52. Son cerca de 1,600 puntos de experiencia: del nivel 0 al 30 en menos de una hora.'),
    tested: t('Se probó con esqueletos en la 26.52. Con zombis es lo mismo, pero nadie publicó una medición.'),
    where: t('En una mazmorra con generador de esqueletos o de zombis. Para el de arañas hay otra granja: aquí no caben por el canal y trepan.'),
    stand: t('En el cuarto de abajo, frente a la trampilla. A más de 16 bloques del generador, se apaga.'),
    places: [
      { kind: 'structure', id: 'dungeon', dim: 'overworld', want: 'skeletons' },
      { kind: 'structure', id: 'dungeon', dim: 'overworld', want: 'zombies' },
    ],
    materials: [
      { id: 'water_bucket', label: t('Cubetas con agua'), amount: 2, note: t('Llénalas en una fuente infinita: van 11') },
      { id: 'solid', label: t('Bloques sólidos'), amount: t('unas 2 pilas'), note: t('Que no dejen pasar la luz') },
      { id: 'sign', label: t('Letrero'), amount: 1 },
      { id: 'trapdoor', label: t('Trampilla de madera'), amount: 1 },
      { id: 'hopper', label: t('Tolva'), amount: 1 },
      { id: 'chest', label: t('Cofre'), amount: 1 },
      { id: 'ladder', label: t('Escaleras de mano'), note: t('Para bajar al cuarto y volver') },
      { id: 'torch', label: t('Antorchas'), amount: t('unas 10') },
      { id: 'sword', label: t('Espada'), note: t('Con Castigo es mucho más rápido') },
    ],
    other: 'xp experience spawner grinder esqueletos zombis huesos flechas mazmorra spawner nivel',
  },
  {
    id: 'drop',
    label: t('Zombis o esqueletos, con caída'),
    gives: t('Experiencia de un golpe, huesos y flechas, o carne podrida'),
    since: '1.19',
    holds: 'watch',
    why: t('La caída tiene poco margen: con 22 bloques viven y con 23 mueren. Así es en Bedrock desde la 1.19 y Mojang dijo que no lo va a cambiar. Si algún día lo hace, hay que ajustar la altura.'),
    rate: t('Nadie ha medido este diseño. El generador da lo mismo con caída o sin ella, pero aquí mueren de un golpe con cualquier espada.'),
    tested: t('Una así se ve funcionando con zombis en la 26.52. Con esqueletos se ve en videos de la 1.21 y de la 26.0.'),
    where: t('En una mazmorra con generador de zombis o de esqueletos.'),
    stand: t('Junto a la tolva, a unos 13 bloques del generador. A más de 16, se apaga.'),
    extra: [
      {
        label: t('Cuánto deben caer'),
        text: t('Lo mismo para zombis y para esqueletos. Se cuenta del piso del pasillo de arriba a la losa donde caen.'),
        rows: [
          { label: t('18 bloques'), text: t('Les quedan unos 3 corazones') },
          { label: t('20 bloques'), text: t('Les quedan unos 2 corazones') },
          { label: t('21 y medio'), text: t('Les queda 1 corazón: es la altura de este plano') },
          { label: t('23 o más'), text: t('Mueren solos y no dan experiencia') },
        ],
      },
      { label: t('¿La subida cambia con esqueletos?'), text: t('En Bedrock no: las burbujas suben igual a los dos. Los zombis solo se vuelven ahogados si pasan 45 segundos bajo el agua, y subir toma 2 o 3. Los esqueletos sí disparan si te ven: no te asomes al cuarto.') },
      { label: t('¿Y sin arena de almas?'), text: t('No se puede con esta altura: si no los subes, quedas a más de 16 bloques del generador. Usa la que no lleva caída.') },
    ],
    places: [
      { kind: 'structure', id: 'dungeon', dim: 'overworld', want: 'skeletons' },
      { kind: 'structure', id: 'dungeon', dim: 'overworld', want: 'zombies' },
    ],
    materials: [
      { id: 'soul_sand', label: t('Arena de almas'), amount: 1, note: t('Hay en el Nether') },
      { id: 'kelp', label: t('Alga'), amount: 24, note: t('Para llenar de agua la columna') },
      { id: 'water_bucket', label: t('Cubetas con agua'), amount: 2, note: t('Llénalas en una fuente infinita: van 12') },
      { id: 'scaffolding', label: t('Andamios'), amount: 23, note: t('Para subir por la columna mientras cavas') },
      { id: 'sign', label: t('Letreros'), amount: 3 },
      { id: 'fence', label: t('Valla'), amount: 1 },
      { id: 'slab', label: t('Losas'), amount: 2 },
      { id: 'hopper', label: t('Tolva'), amount: 1 },
      { id: 'chest', label: t('Cofres'), amount: 2 },
      { id: 'solid', label: t('Bloques sólidos'), amount: t('1 pila'), note: t('Que no dejen pasar la luz') },
      { id: 'torch', label: t('Antorchas'), amount: t('1 pila') },
      { id: 'pickaxe', label: t('Pico'), note: t('Son unos 550 bloques: llévate más de uno') },
      { id: 'sword', label: t('Espada'), note: t('Cualquiera. Con Saqueo sueltan más') },
    ],
    other: 'xp experience spawner grinder zombie skeleton drop farm elevador burbujas mazmorra nivel altura corazon',
  },
  {
    id: 'spider',
    label: t('Arañas'),
    gives: t('Cuerda, ojos de araña y experiencia'),
    since: '1.19',
    holds: 'watch',
    why: t('Nada de lo que usa ha cambiado desde la 1.19. El riesgo es otro: a veces se atora con un esqueleto que llega montado en una araña o con un ahogado. Mátalo con arco por el hueco, o aléjate y regresa.'),
    rate: t('Nadie ha medido este diseño. Cada araña da 5 puntos de experiencia, igual que un esqueleto, y de 0 a 2 cuerdas. Si solo quieres experiencia, conviene más una de esqueletos o zombis.'),
    tested: t('Unos 10 jugadores muestran túneles así en Bedrock entre 2023 y 2026. Las medidas son de un video de octubre de 2026.'),
    where: t('En una mazmorra con generador de arañas. Las arañas de cueva, las de las minas, no: caben por el hueco y envenenan.'),
    stand: t('Frente al cofre, a unos 14 bloques del generador. No alargues el túnel: a más de 16, se apaga.'),
    places: [{ kind: 'structure', id: 'dungeon', dim: 'overworld', want: 'spiders' }],
    materials: [
      { id: 'pickaxe', label: t('Pico'), note: t('Son unos 690 bloques: llévate más de uno') },
      { id: 'slab', label: t('Losas'), amount: 22 },
      { id: 'fence_gate', label: t('Puertas de valla'), amount: 3 },
      { id: 'trapdoor', label: t('Trampillas de madera'), amount: 3 },
      { id: 'hopper', label: t('Tolvas'), amount: 4 },
      { id: 'chest', label: t('Cofres'), amount: 2 },
      { id: 'water_bucket', label: t('Cubetas con agua'), amount: 2, note: t('Llénalas en una fuente infinita: van 4') },
      { id: 'torch', label: t('Antorchas'), amount: t('1 pila') },
      { id: 'solid', label: t('Bloques sólidos'), note: t('3 sobre el cofre y los que pidan las cuevas de alrededor') },
      { id: 'sword', label: t('Espada'), note: t('Mejor con Saqueo III') },
    ],
    other: 'spider farm spawner hilo cuerda string eye ojo mazmorra generador',
  },
  {
    id: 'cane',
    label: t('Caña de azúcar'),
    gives: t('Papel para los aldeanos y los cohetes, y azúcar'),
    since: '1.19.50',
    holds: 'solid',
    why: t('Son bloques sencillos y no depende de ninguna criatura.'),
    rate: t('Da poco, pero sola: en Bedrock cada planta crece un bloque cada 54 minutos en promedio. Con 8 plantas son unas 9 cañas por hora; con 34, unas 38.'),
    tested: t('Los pistones con observadores se ven funcionando en un video de Bedrock de octubre de 2026, con la 26.60.'),
    where: t('Donde pases mucho tiempo, como tu base: solo crece si estás cerca.'),
    stand: t('En cualquier lado, a menos de 64 bloques.'),
    places: [],
    materials: [
      { id: 'cane', label: t('Caña de azúcar'), amount: 8, note: t('Y 2 más, para probarla') },
      { id: 'mud', label: t('Lodo'), amount: 8, note: t('Usa una botella con agua en un bloque de tierra') },
      { id: 'piston', label: t('Pistones'), amount: 8 },
      { id: 'observer', label: t('Observadores'), amount: 8 },
      { id: 'redstone', label: t('Polvo de redstone'), amount: 8 },
      { id: 'hopper', label: t('Tolvas'), amount: 8 },
      { id: 'chest', label: t('Cofres'), amount: 2 },
      { id: 'water_bucket', label: t('Cubetas con agua'), amount: 2, note: t('Llénalas en una fuente infinita: van 8') },
      { id: 'glass', label: t('Cristal'), amount: 24 },
      { id: 'solid', label: t('Bloques sólidos'), amount: t('1 pila') },
    ],
    other: 'sugar cane farm papel azucar paper observador piston',
  },
]));

export const farmById = (id) => FARMS().find((f) => f.id === id) ?? null;

/** Granjas que se ven mucho y que no están, con la razón. @type {() => readonly { id: string, label: string, why: string }[]} */
export const LEFT_OUT = perLanguage(() => Object.freeze([
  { id: 'crops', label: t('Zanahorias o papas con un granjero'), why: t('Hoy funciona, pero se ha descompuesto tres veces: de la 1.16 a la 1.17.40, de la 1.19.70 a la 1.21.51 y de la 26.11 a la 26.20.') },
  { id: 'cave', label: t('Arañas de cueva'), why: t('Caben por medio bloque y envenenan. El túnel de arañas sirve con varios cambios, pero muy pocos lo han mostrado funcionando.') },
  { id: 'scare', label: t('Hierro asustando aldeanos con un zombi'), why: t('También es de Java. En Bedrock los gólems no salen por miedo, sino por camas y trabajo.') },
  { id: 'trident', label: t('Matador de tridentes'), why: t('Dejó de hacer daño en la 1.21.90 y los tridentes a veces se pierden al volver a entrar al mundo. Aquí los monstruos se matan a mano.') },
  { id: 'swamp', label: t('Slimes en un pantano'), why: t('Depende de la luna y de la luz, y no hay una prueba clara en Bedrock.') },
]));

/** Versiones donde cambia algo de esta guía. */
export const FARM_MILESTONES = Object.freeze(['26.50', '1.21.60', '1.21', '1.19.50', '1.19', '1.18.10', '1.16']);

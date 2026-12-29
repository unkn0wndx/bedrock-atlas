// Puente entre cubiomes-bedrock y JavaScript.
//
// Todo lo que la app necesita del motor pasa por aquí. Las funciones usan
// tipos simples (int, punteros a buffers) para que el lado JS no dependa del
// layout de las estructuras internas del motor, que puede cambiar al
// actualizarlo. Ver docs/engine-update.md.

#include "generator.h"
#include "finders.h"
#include "biomenoise.h"
#include "cave.h"
#include "util.h"

#include <emscripten/emscripten.h>
#include <stdlib.h>
#include <string.h>

#define API EMSCRIPTEN_KEEPALIVE

// Versión del puente. Súbela cuando cambie la firma o el resultado de alguna función.
// 2: eng_strongholds y eng_structure_y; eng_village_strongholds ya no devuelve
//    una cuarta fortaleza de más; eng_structures(Stronghold) incluye las de aldeas.
// 3: eng_heights.
// 4: eng_structure_details; se quita eng_str2mc.
// 5: eng_dungeons.
API int eng_bridge_version(void) { return 5; }

// --- Versiones y nombres -----------------------------------------------------

API int eng_newest_mc(void) { return MC_NEWEST; }
API const char *eng_mc2str(int mc) { return mc2str(mc); }
API const char *eng_struct2str(int stype) { return struct2str(stype); }
API const char *eng_biome2str(int mc, int id) { return biome2str(mc, id); }
API int eng_feature_num(void) { return FEATURE_NUM; }

static unsigned char g_colors[256][3];
static int g_colors_ready = 0;

// 256 colores RGB (768 bytes), indexados por id de bioma.
API unsigned char *eng_biome_colors(void)
{
    if (!g_colors_ready)
    {
        initBiomeColors(g_colors);
        g_colors_ready = 1;
    }
    return &g_colors[0][0];
}

// --- Generador ---------------------------------------------------------------

// Bedrock pone 3 fortalezas junto a aldeas; el arreglo deja margen por si una
// versión futura del motor cambia ese número.
#define VILLAGE_SH_MAX 8

// El terreno con sus cuevas, para las mazmorras. Se arma la primera vez que hace falta.
typedef struct
{
    TerrainNoise tn;
    TerrainShaper ts;
    CaveNoise cn; // apunta a su propio buffer: no se puede mover ni copiar
} Caves;

typedef struct
{
    Generator g;
    SurfaceNoise sn; // para validar End Cities y para la altura del terreno de antes de 1.18
    int sn_ready;
    Pos vsh[VILLAGE_SH_MAX]; // fortalezas junto a aldeas (se calculan una vez por seed)
    int vsh_n;               // cuántas hay; -1 = todavía no se calcularon
    Caves *caves;            // NULL = todavía no se arma
} Engine;

API Engine *eng_create(int mc)
{
    Engine *e = (Engine *) calloc(1, sizeof(Engine));
    if (!e) return NULL;
    setupGenerator(&e->g, mc, 0);
    e->vsh_n = -1;
    return e;
}

static void drop_caves(Engine *e)
{
    free(e->caves);
    e->caves = NULL;
}

API void eng_destroy(Engine *e)
{
    drop_caves(e);
    free(e);
}

// dim: 0 = Overworld, -1 = Nether, 1 = End.
API void eng_apply_seed(Engine *e, int dim, uint64_t seed)
{
    applySeed(&e->g, dim, seed);
    e->vsh_n = -1;
    e->sn_ready = 0;
    drop_caves(e);
    if (dim == DIM_END)
    {
        initSurfaceNoise(&e->sn, DIM_END, seed);
        e->sn_ready = 1;
    }
}

// Biomas de un área. scale: 1, 4, 16, 64 o 256 bloques por celda.
// (x, z) es la esquina noroeste en unidades de esa escala. y en escala 1:4
// (salvo scale == 1). Escribe w*h ids en out; devuelve 0 si salió bien.
API int eng_gen_biomes(Engine *e, int *out, int scale, int x, int z,
                       int w, int h, int y)
{
    Range r = {scale, x, z, w, h, y, 1};
    int *cache = allocCache(&e->g, r);
    if (!cache) return -1;
    int err = genBiomes(&e->g, cache, r);
    if (!err) memcpy(out, cache, sizeof(int) * (size_t)w * (size_t)h);
    free(cache);
    return err;
}

API int eng_biome_at(Engine *e, int scale, int x, int y, int z)
{
    return getBiomeAt(&e->g, scale, x, y, z);
}

// --- Estructuras -------------------------------------------------------------

static int bridge_floordiv(int a, int b)
{
    int q = a / b;
    if ((a % b != 0) && ((a < 0) != (b < 0))) q--;
    return q;
}

// Dimensión en la que aparece un tipo de estructura, o 99 si la versión no
// lo tiene.
API int eng_struct_dim(int stype, int mc)
{
    StructureConfig sc;
    if (!getStructureConfig(stype, mc, &sc)) return 99;
    return sc.dim;
}

// --- Fortalezas ----------------------------------------------------------------
//
// Bedrock las pone de dos formas (finders.c del motor):
//  1. Junto a aldeas (nextVillageStronghold): desde un ángulo al azar y a
//     40-55 chunks del origen, busca una aldea en una ventana de 16x16 chunks;
//     si la encuentra pone la fortaleza 4 bloques al noroeste de ella y avanza
//     0.6*pi y 8 chunks; si no, avanza 0.25*pi y 4 chunks. Son 3.
//  2. En una cuadrícula de 200x200 chunks (getStaticStronghold): en cada celda,
//     un intento en los 100x100 chunks del centro, con 25 % de probabilidad.

enum { SH_KIND_VILLAGE = 0, SH_KIND_GRID = 1 };

// Calcula (una sola vez por seed) las fortalezas junto a aldeas.
static int village_strongholds(Engine *e)
{
    if (e->vsh_n >= 0) return e->vsh_n;
    e->vsh_n = 0;
    if (e->g.dim != DIM_OVERWORLD) return 0;
    StrongholdIter sh;
    memset(&sh, 0, sizeof sh);
    while (e->vsh_n < VILLAGE_SH_MAX)
    {
        // Devuelve cuántas quedan contando la recién encontrada. Con 0 o menos
        // la búsqueda ya se pasó del total y esa posición no es una fortaleza.
        int left = nextVillageStronghold(&sh, &e->g);
        if (left <= 0) break;
        e->vsh[e->vsh_n++] = sh.pos;
        if (left == 1) break; // era la última: no hace falta buscar otra
    }
    return e->vsh_n;
}

static int is_village_stronghold(Engine *e, int x, int z)
{
    int n = village_strongholds(e);
    for (int i = 0; i < n; i++)
        if (e->vsh[i].x == x && e->vsh[i].z == z) return 1;
    return 0;
}

// Escribe en out las fortalezas del rectángulo, de a `stride` enteros:
// (x, z) y, si stride >= 3, el tipo (SH_KIND_*). Devuelve cuántas escribió.
static int collect_strongholds(Engine *e, int x0, int z0, int x1, int z1,
                               int *out, int stride, int max_out)
{
    Generator *g = &e->g;
    StructureConfig sc;
    if (g->dim != DIM_OVERWORLD || !getStructureConfig(Stronghold, g->mc, &sc))
        return 0;

    int n = 0;
    int nv = village_strongholds(e);
    for (int i = 0; i < nv && n < max_out; i++)
    {
        Pos p = e->vsh[i];
        if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
        out[stride*n] = p.x;
        out[stride*n+1] = p.z;
        if (stride >= 3) out[stride*n+2] = SH_KIND_VILLAGE;
        n++;
    }

    int reg = sc.regionSize * 16;
    int rx0 = bridge_floordiv(x0, reg) - 1, rz0 = bridge_floordiv(z0, reg) - 1;
    int rx1 = bridge_floordiv(x1, reg) + 1, rz1 = bridge_floordiv(z1, reg) + 1;
    for (int rx = rx0; rx <= rx1 && n < max_out; rx++)
    {
        for (int rz = rz0; rz <= rz1 && n < max_out; rz++)
        {
            Pos p;
            if (!getStructurePos(Stronghold, g->mc, g->seed, rx, rz, &p)) continue;
            if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
            if (is_village_stronghold(e, p.x, p.z)) continue; // ya se escribió
            out[stride*n] = p.x;
            out[stride*n+1] = p.z;
            if (stride >= 3) out[stride*n+2] = SH_KIND_GRID;
            n++;
        }
    }
    return n;
}

// Todas las fortalezas del rectángulo de bloques [x0,x1] x [z0,z1]. Escribe
// tríos (x, z, tipo) en out, hasta max_out tríos; tipo 0 = junto a aldea,
// 1 = de la cuadrícula. Devuelve cuántas encontró (0 fuera del Overworld).
API int eng_strongholds(Engine *e, int x0, int z0, int x1, int z1,
                        int *out, int max_out)
{
    return collect_strongholds(e, x0, z0, x1, z1, out, 3, max_out);
}

// Estructuras de un tipo dentro del rectángulo de bloques [x0,x1] x [z0,z1].
// Escribe pares (x, z) en out, hasta max_out pares. Devuelve cuántos encontró,
// -1 si la versión no tiene ese tipo, -2 si no es de esta dimensión.
API int eng_structures(Engine *e, int stype, int x0, int z0, int x1, int z1,
                       int *out, int max_out)
{
    Generator *g = &e->g;
    StructureConfig sc;
    if (!getStructureConfig(stype, g->mc, &sc)) return -1;
    if (sc.dim != g->dim) return -2;

    if (stype == Stronghold)
        return collect_strongholds(e, x0, z0, x1, z1, out, 2, max_out);

    int n = 0;

    if (stype == Mineshaft)
    {
        // Una por chunk como máximo: se revisan los chunks del área.
        int cx0 = bridge_floordiv(x0, 16), cz0 = bridge_floordiv(z0, 16);
        int cx1 = bridge_floordiv(x1, 16), cz1 = bridge_floordiv(z1, 16);
        Pos *buf = (Pos *) malloc(sizeof(Pos) * (size_t)max_out);
        if (!buf) return 0;
        int cnt = getMineshafts(g->mc, g->seed, cx0, cz0, cx1, cz1, buf, max_out);
        if (cnt > max_out) cnt = max_out;
        for (int i = 0; i < cnt; i++)
        {
            if (!isViableStructurePos(stype, g, buf[i].x, buf[i].z, 0)) continue;
            out[2*n] = buf[i].x;
            out[2*n+1] = buf[i].z;
            n++;
        }
        free(buf);
        return n;
    }

    int reg = sc.regionSize * 16;
    int rx0 = bridge_floordiv(x0, reg) - 1, rz0 = bridge_floordiv(z0, reg) - 1;
    int rx1 = bridge_floordiv(x1, reg) + 1, rz1 = bridge_floordiv(z1, reg) + 1;

    for (int rx = rx0; rx <= rx1 && n < max_out; rx++)
    {
        for (int rz = rz0; rz <= rz1 && n < max_out; rz++)
        {
            Pos p;
            if (!getStructurePos(stype, g->mc, g->seed, rx, rz, &p)) continue;
            if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
            if (!isViableStructurePos(stype, g, p.x, p.z, 0)) continue;
            if (!isViableStructureTerrain(stype, g, p.x, p.z)) continue;
            if (stype == End_City && e->sn_ready &&
                !isViableEndCityTerrain(g, &e->sn, p.x, p.z)) continue;
            out[2*n] = p.x;
            out[2*n+1] = p.z;
            n++;
        }
    }
    return n;
}

// Fortalezas que Bedrock pone junto a aldeas (3), en el orden en que las
// coloca. Escribe hasta max_out pares (x, z) y devuelve cuántos.
API int eng_village_strongholds(Engine *e, int *out, int max_out)
{
    int n = village_strongholds(e);
    if (n > max_out) n = max_out;
    for (int i = 0; i < n; i++)
    {
        out[2*i] = e->vsh[i].x;
        out[2*i+1] = e->vsh[i].z;
    }
    return n;
}

// --- Mazmorras -------------------------------------------------------------------
//
// eng_structures no las da: puede haber varias en un chunk. Dependen de la forma
// de las cuevas, que el motor solo aproxima (ADR 0043).

// Enteros por mazmorra en la salida de eng_dungeons: x, y, z del generador, el
// monstruo (0 zombi, 1 esqueleto, 2 araña), cuántos cofres y (x, y, z) de cada uno.
enum { DUNGEON_STRIDE = 11 };

API int eng_dungeon_stride(void) { return DUNGEON_STRIDE; }

static int same_column(const int *out, int from, int to, int x, int z)
{
    for (int i = from; i < to; i++)
        if (out[i*DUNGEON_STRIDE] == x && out[i*DUNGEON_STRIDE + 2] == z) return 1;
    return 0;
}

// Mazmorras con el generador dentro del rectángulo de bloques [x0,x1] x [z0,z1].
// Escribe hasta max_out y devuelve cuántas. Ninguna fuera de la superficie ni
// antes de la 1.18.
API int eng_dungeons(Engine *e, int x0, int z0, int x1, int z1, int *out, int max_out)
{
    Generator *g = &e->g;
    if (g->dim != DIM_OVERWORLD || g->mc < MC_1_18) return 0;
    if (!e->caves)
    {
        Caves *c = (Caves *) malloc(sizeof(Caves));
        if (!c) return 0;
        initTerrainNoise(&c->tn, g->seed);
        initTerrainShaper(&c->ts);
        initCaveNoise(&c->cn, g->seed);
        e->caves = c;
    }

    // Lo que adorna un chunk cae 8 bloques más al sureste.
    int cx0 = bridge_floordiv(x0 - 8, 16), cz0 = bridge_floordiv(z0 - 8, 16);
    int cx1 = bridge_floordiv(x1 - 8, 16), cz1 = bridge_floordiv(z1 - 8, 16);
    int n = 0;
    for (int cz = cz0; cz <= cz1; cz++)
    {
        for (int cx = cx0; cx <= cx1; cx++)
        {
            // getDungeons solo escribe los cofres que sí puso: los demás se reconocen
            // porque conservan esta altura, que no existe.
            DungeonData found[DUNGEON_MAX_PER_CHUNK];
            for (int i = 0; i < DUNGEON_MAX_PER_CHUNK; i++)
                for (int k = 0; k < 2; k++) found[i].chests[k].y = INT_MIN;
            int cnt = getDungeons(&g->bn, &e->caves->tn, &e->caves->ts, &e->caves->cn,
                                  g->mc, g->seed, cx, cz, found, DUNGEON_MAX_PER_CHUNK);
            int first = n;
            for (int i = 0; i < cnt && n < max_out; i++)
            {
                const DungeonData *d = &found[i];
                if (d->pos.x < x0 || d->pos.x > x1 || d->pos.z < z0 || d->pos.z > z1) continue;
                // Una marca se identifica por su x y z: de dos en la misma columna, una.
                if (same_column(out, first, n, d->pos.x, d->pos.z)) continue;
                int *at = out + n++ * DUNGEON_STRIDE;
                memset(at, 0, sizeof(int) * DUNGEON_STRIDE);
                at[0] = d->pos.x;
                at[1] = d->pos.y;
                at[2] = d->pos.z;
                at[3] = d->mobType == DUNGEON_SKELETON ? 1 : d->mobType == DUNGEON_SPIDER ? 2 : 0;
                for (int k = 0; k < 2; k++)
                {
                    if (d->chests[k].y == INT_MIN) continue;
                    int *chest = at + 5 + 3 * at[4]++;
                    chest[0] = d->chests[k].x;
                    chest[1] = d->chests[k].y;
                    chest[2] = d->chests[k].z;
                }
            }
        }
    }
    return n;
}

// --- Altura (Y) ----------------------------------------------------------------

enum { Y_NONE = 0, Y_START_PIECE = 1, Y_END_PORTAL = 2 };

static int same_region_pos(Engine *e, int stype, int x, int z)
{
    StructureConfig sc;
    if (!getStructureConfig(stype, e->g.mc, &sc)) return 0;
    int reg = sc.regionSize * 16;
    Pos p;
    if (!getStructurePos(stype, e->g.mc, e->g.seed,
                         bridge_floordiv(x, reg), bridge_floordiv(z, reg), &p))
        return 0;
    return p.x == x && p.z == z;
}

// Altura de una estructura ya predicha en (x, z), solo para los tipos en que
// sale del RNG y no del terreno. Escribe (x, y, z) del punto al que se refiere
// la altura y devuelve qué es:
//   1 = trial chambers: pieza inicial (Y entre -40 y -20)
//   2 = fortaleza: centro del portal del End (el bloque de los marcos)
//   0 = no se sabe (otro tipo, otra dimensión o (x, z) no es una predicción)
API int eng_structure_y(Engine *e, int stype, int x, int z, int *out)
{
    Generator *g = &e->g;
    StructureConfig sc;
    if (!getStructureConfig(stype, g->mc, &sc) || sc.dim != g->dim) return Y_NONE;

    if (stype == Trial_Chambers)
    {
        if (!same_region_pos(e, stype, x, z)) return Y_NONE;
        StructureVariant sv;
        if (!getVariant(&sv, stype, g->mc, g->seed, x, z, -1)) return Y_NONE;
        out[0] = x;
        out[1] = sv.y;
        out[2] = z;
        return Y_START_PIECE;
    }

    if (stype == Stronghold)
    {
        if (!is_village_stronghold(e, x, z) && !same_region_pos(e, stype, x, z))
            return Y_NONE;
        StrongholdLayout *sh = (StrongholdLayout *) malloc(sizeof(StrongholdLayout));
        if (!sh) return Y_NONE;
        int kind = Y_NONE;
        if (getStrongholdLayout(sh, g->mc, g->seed, x >> 4, z >> 4) > 0)
        {
            StrongholdPortalFrame fr[12];
            if (getStrongholdPortalFrames(fr, sh) == 12)
            {
                // Los 12 marcos rodean el portal de 3x3: su promedio es el centro.
                int sx = 0, sz = 0;
                for (int i = 0; i < 12; i++) { sx += fr[i].pos.x; sz += fr[i].pos.z; }
                out[0] = bridge_floordiv(sx, 12);
                out[1] = fr[0].pos.y;
                out[2] = bridge_floordiv(sz, 12);
                kind = Y_END_PORTAL;
            }
            else
            {
                // Sin cuarto del portal: la escalera de caracol de la entrada.
                const Piece *p = &sh->pieces[0];
                out[0] = (p->bb.minX + p->bb.maxX) / 2;
                out[1] = p->bb.minY;
                out[2] = (p->bb.minZ + p->bb.maxZ) / 2;
                kind = Y_START_PIECE;
            }
        }
        free(sh);
        return kind;
    }

    return Y_NONE;
}

// --- Qué hay adentro ------------------------------------------------------------
//
// Solo lo que el motor calcula con las reglas de Bedrock y el RNG de la semilla.
// Ver docs/decisions/0024-que-hay-adentro.md: qué se comparó y qué se dejó fuera.

// Enteros por estructura en la salida de eng_structure_details. Los primeros son:
//   out[0] = 1 si se sabe, 0 si no (y el resto queda en 0)
// y después, según el tipo:
//   End_City:   [1] hay barco, [2,3] centro del barco (x, z)
//   Village:    [1] aldea de zombis, [2] edificios, y tres listas de casas
//               herrero de armas (x, z, 1 si trae cofre), armero (x, z) y
//               herrero de herramientas (x, z)
//   Igloo:      [1] sótano
//   Stronghold: [1] ojos puestos en el portal, o -1 si no se puede saber
//   Fortress:   una lista de generadores de blazes (x, y, z) y otra de cuartos
//               de verrugas (x, z)
//   Bastion:    [1] tipo: 0 viviendas, 1 establo de hoglins, 2 tesoro, 3 puente
// Una lista es su cantidad y luego DETAIL_LIST_MAX lugares de tamaño fijo.
enum { DETAIL_STRIDE = 62, DETAIL_LIST_MAX = 8 };

API int eng_detail_stride(void) { return DETAIL_STRIDE; }
API int eng_detail_list_max(void) { return DETAIL_LIST_MAX; }

// Las piezas de una estructura no caben cómodas en la pila: un solo lugar para todas.
enum { DETAIL_PIECES_MAX = 1024 }; // más que cualquier *_PIECES_MAX del motor

// La estructura de ese tipo que eng_structures da en (x, z): lo que devuelve
// isViableStructurePos (en las aldeas, su bioma), o 0 si ahí no hay ninguna.
static int predicted_at(Engine *e, int stype, int x, int z)
{
    if (stype == Stronghold && is_village_stronghold(e, x, z)) return 1;
    if (!same_region_pos(e, stype, x, z)) return 0;
    int id = isViableStructurePos(stype, &e->g, x, z, 0);
    if (id && stype == End_City && e->sn_ready &&
        !isViableEndCityTerrain(&e->g, &e->sn, x, z)) return 0;
    return id;
}

// Agrega un lugar a una lista: los primeros `size` de a, b, c.
static void push_place(int *list, int size, int a, int b, int c)
{
    int n = list[0]++;
    if (n >= DETAIL_LIST_MAX) return; // la cantidad sigue bien aunque no quepa el lugar
    int *at = list + 1 + n * size;
    at[0] = a;
    at[1] = b;
    if (size == 3) at[2] = c;
}

static int mid(int a, int b) { return bridge_floordiv(a + b, 2); }

// Agrega el centro (x, z) de una pieza y, si size == 3, un dato más.
static void push_piece(int *list, int size, const Piece *p, int extra)
{
    push_place(list, size, mid(p->bb.minX, p->bb.maxX), mid(p->bb.minZ, p->bb.maxZ), extra);
}

// Lo que el motor llama "casa" incluye granjas, corrales y plazas sueltas, que no
// son edificios. Sin ellos la cuenta es la misma que da Chunkbase.
static int is_building(const char *name)
{
    return !strstr(name, "_farm") && !strstr(name, "animal_pen") && !strstr(name, "meeting_point");
}

// De las casas del herrero de armas, estas dos no traen cofre.
static int has_smith_chest(const char *name)
{
    return !strstr(name, "taiga_weaponsmith_2") && !strstr(name, "savanna_weaponsmith_1");
}

static int details_at(Engine *e, int stype, int x, int z, int *out, Piece *pieces)
{
    Generator *g = &e->g;
    int biome = predicted_at(e, stype, x, z);
    if (!biome) return 0;
    int cx = x >> 4, cz = z >> 4;
    StructureVariant sv;

    switch (stype)
    {
    case End_City:
    {
        int n = getEndCityPieces(pieces, g->seed, cx, cz);
        for (int i = 0; i < n; i++)
        {
            if (pieces[i].type != END_SHIP) continue;
            out[1] = 1;
            out[2] = mid(pieces[i].bb.minX, pieces[i].bb.maxX);
            out[3] = mid(pieces[i].bb.minZ, pieces[i].bb.maxZ);
        }
        return n > 0;
    }

    case Village:
    {
        int *weaponsmiths = out + 3;
        int *armorers = weaponsmiths + 1 + 3 * DETAIL_LIST_MAX;
        int *toolsmiths = armorers + 1 + 2 * DETAIL_LIST_MAX;
        if (!getVariant(&sv, stype, g->mc, g->seed, x, z, biome)) return 0;
        int n = getVillagePieces(pieces, VILLAGE_PIECES_MAX, g->mc, g->seed, cx, cz, biome);
        if (n <= 0) return 0;
        out[1] = sv.abandoned;
        for (int i = 0; i < n; i++)
        {
            const Piece *p = &pieces[i];
            if (p->type != VILLAGE_HOUSE || !p->name) continue;
            out[2] += is_building(p->name);
            // En la tabla del motor una se llama "weapon_smith" y las demás "weaponsmith".
            if (strstr(p->name, "weaponsmith") || strstr(p->name, "weapon_smith"))
                push_piece(weaponsmiths, 3, p, has_smith_chest(p->name));
            else if (strstr(p->name, "armorer"))
                push_piece(armorers, 2, p, 0);
            else if (strstr(p->name, "tool_smith"))
                push_piece(toolsmiths, 2, p, 0);
        }
        return 1;
    }

    case Igloo:
        if (!getVariant(&sv, stype, g->mc, g->seed, x, z, biome)) return 0;
        out[1] = sv.basement;
        return 1;

    case Stronghold:
    {
        StrongholdLayout *sh = (StrongholdLayout *) malloc(sizeof(StrongholdLayout));
        if (!sh) return 0;
        StrongholdPortalFrame fr[12];
        int known = getStrongholdLayout(sh, g->mc, g->seed, cx, cz) > 0 &&
                    getStrongholdPortalFramesG(fr, sh, g) == 12;
        for (int i = 0; known && i < 12; i++)
        {
            if (fr[i].hasEye < 0) { out[1] = -1; break; }
            out[1] += fr[i].hasEye;
        }
        free(sh);
        return known;
    }

    case Fortress:
    {
        int n = getFortressPieces(pieces, DETAIL_PIECES_MAX, g->mc, g->seed, cx, cz);
        for (int i = 0; i < n; i++)
        {
            Pos3 s;
            if (getFortressSpawnerPos(&pieces[i], &s))
                push_place(out + 1, 3, s.x, s.y, s.z);
            else if (pieces[i].type == CORRIDOR_NETHER_WART)
                push_piece(out + 2 + 3 * DETAIL_LIST_MAX, 2, &pieces[i], 0);
        }
        return n > 0;
    }

    case Bastion:
        if (!getVariant(&sv, stype, g->mc, g->seed, x, z, biome)) return 0;
        out[1] = sv.start;
        return 1;
    }
    return 0;
}

// Qué hay adentro de n estructuras de un tipo. xz: pares (x, z) tal como los dio
// eng_structures; out: n * DETAIL_STRIDE enteros. Devuelve 1, o 0 si de este tipo,
// dimensión o generación no se sabe (y entonces no escribe nada).
API int eng_structure_details(Engine *e, int stype, const int *xz, int n, int *out)
{
    StructureConfig sc;
    // Lo anterior a la 1.18 no se ha comparado con nada: mejor no decirlo.
    if (e->g.mc < MC_1_18 || !getStructureConfig(stype, e->g.mc, &sc) || sc.dim != e->g.dim)
        return 0;
    switch (stype)
    {
    case End_City: case Village: case Igloo: case Stronghold: case Fortress: case Bastion: break;
    default: return 0;
    }
    Piece *pieces = (Piece *) malloc(sizeof(Piece) * DETAIL_PIECES_MAX);
    if (!pieces) return 0;
    memset(out, 0, sizeof(int) * DETAIL_STRIDE * (size_t)n);
    for (int i = 0; i < n; i++)
    {
        int *at = out + (size_t)i * DETAIL_STRIDE;
        at[0] = details_at(e, stype, xz[2*i], xz[2*i+1], at, pieces);
    }
    free(pieces);
    return 1;
}

// Altura aproximada del terreno: en out, w*h alturas en bloques, fila por fila.
// step: cada cuántos bloques va una muestra (múltiplo de 4). (x, z) es la esquina
// noroeste en unidades de step, como en eng_gen_biomes con la misma escala, y se
// mide en el centro de cada celda. No cuenta cuevas, ríos angostos ni picos: es la
// altura base con la que el juego arma el terreno.
// Devuelve 0 si salió bien o distinto de 0 si esta dimensión o versión no la tiene
// (solo la superficie; en el End habría que calcularla punto por punto y es muy lento).
API int eng_heights(Engine *e, float *out, int step, int x, int z, int w, int h)
{
    Generator *g = &e->g;
    if (g->dim != DIM_OVERWORLD || step < 4 || step % 4) return -1;
    if (!e->sn_ready)
    {
        initSurfaceNoise(&e->sn, g->dim, g->seed);
        e->sn_ready = 1;
    }
    int k = step / 4;
    if (k == 1) return mapApproxHeight(out, NULL, g, &e->sn, x, z, w, h);
    for (int j = 0; j < h; j++)
    {
        for (int i = 0; i < w; i++)
        {
            int err = mapApproxHeight(&out[j*w+i], NULL, g, &e->sn,
                                      (x+i)*k + k/2, (z+j)*k + k/2, 1, 1);
            if (err) return err;
        }
    }
    return 0;
}

// Punto de aparición aproximado (rápido). Escribe (x, z) en out.
API void eng_estimate_spawn(Engine *e, int *out)
{
    Pos p = estimateSpawn(&e->g, NULL);
    out[0] = p.x;
    out[1] = p.z;
}

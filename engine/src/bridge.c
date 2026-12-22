// Puente entre cubiomes-bedrock y JavaScript.
//
// Todo lo que la app necesita del motor pasa por aquí. Las funciones usan
// tipos simples (int, punteros a buffers) para que el lado JS no dependa del
// layout de las estructuras internas del motor, que puede cambiar al
// actualizarlo. Ver docs/engine-update.md.

#include "generator.h"
#include "finders.h"
#include "biomenoise.h"
#include "util.h"

#include <emscripten/emscripten.h>
#include <stdlib.h>
#include <string.h>

#define API EMSCRIPTEN_KEEPALIVE

// Versión del puente. Súbela cuando cambie la firma de alguna función.
API int eng_bridge_version(void) { return 1; }

// --- Versiones y nombres -----------------------------------------------------

API int eng_newest_mc(void) { return MC_NEWEST; }
API const char *eng_mc2str(int mc) { return mc2str(mc); }
API int eng_str2mc(const char *s) { return str2mc(s); }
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

typedef struct
{
    Generator g;
    SurfaceNoise sn; // solo para validar End Cities
    int sn_ready;
} Engine;

API Engine *eng_create(int mc)
{
    Engine *e = (Engine *) calloc(1, sizeof(Engine));
    if (!e) return NULL;
    setupGenerator(&e->g, mc, 0);
    return e;
}

API void eng_destroy(Engine *e) { free(e); }

// dim: 0 = Overworld, -1 = Nether, 1 = End.
API void eng_apply_seed(Engine *e, int dim, uint64_t seed)
{
    applySeed(&e->g, dim, seed);
    e->sn_ready = 0;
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

// Bedrock pone las primeras fortalezas cerca de aldeas. Escribe hasta
// max_out pares (x, z) y devuelve cuántos.
API int eng_village_strongholds(Engine *e, int *out, int max_out)
{
    Generator *g = &e->g;
    if (g->dim != DIM_OVERWORLD) return 0;
    StrongholdIter sh;
    memset(&sh, 0, sizeof sh);
    int n = 0;
    while (n < max_out)
    {
        int left = nextVillageStronghold(&sh, g);
        out[2*n] = sh.pos.x;
        out[2*n+1] = sh.pos.z;
        n++;
        if (left <= 0) break;
    }
    return n;
}

// Punto de aparición aproximado (rápido). Escribe (x, z) en out.
API void eng_estimate_spawn(Engine *e, int *out)
{
    Pos p = estimateSpawn(&e->g, NULL);
    out[0] = p.x;
    out[1] = p.z;
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countsInWords, exportFileName, photosToExport, splitPath, worldFileContents } from './world-file-text.js';

test('el nombre sugerido lleva el mundo y la fecha local', () => {
  const day = new Date(2026, 11, 2, 23, 30);
  assert.equal(exportFileName('Mundo principal', day), 'Mundo principal - 2026-12-02.atlas.json');
  assert.equal(exportFileName('Base: norte/sur?', day), 'Base- norte-sur- - 2026-12-02.atlas.json');
  assert.equal(exportFileName('   ', day), 'Mundo - 2026-12-02.atlas.json');
});

test('separa la carpeta y el nombre del archivo', () => {
  assert.deepEqual(splitPath('D:\\Exportados\\mundo.atlas.json'), { folder: 'D:\\Exportados', name: 'mundo.atlas.json' });
  assert.deepEqual(splitPath('/home/test-user/mundo.atlas.json'), { folder: '/home/test-user', name: 'mundo.atlas.json' });
  assert.deepEqual(splitPath('/mundo.atlas.json'), { folder: '/', name: 'mundo.atlas.json' });
  assert.deepEqual(splitPath('mundo.atlas.json'), { folder: '', name: 'mundo.atlas.json' });
});

test('dice lo que trae un archivo', () => {
  assert.equal(worldFileContents({ marks: 15, markers: 1, snapshots: 0 }), '15 estructuras anotadas · 1 marcador');
  assert.equal(worldFileContents({ marks: 0, markers: 0, snapshots: 0 }), 'Sin estructuras anotadas, marcadores ni fotos');
  assert.equal(countsInWords({ marks: 2, markers: 1, snapshots: 1 }), '2 estructuras anotadas, 1 marcador y 1 foto del mapa');
  assert.equal(countsInWords({ marks: 0, markers: 3, snapshots: 0 }), '3 marcadores');
  assert.equal(countsInWords({ marks: 1, markers: 0 }), '1 estructura anotada');
  assert.equal(countsInWords({ marks: 0, markers: 0, snapshots: 0 }), null);
  assert.equal(worldFileContents({ marks: 0, markers: 2, snapshots: 1, photos: 3 }), '2 marcadores · 3 fotos de marcadores · 1 foto del mapa');
});

test('las fotos que irían en un archivo: cada una cuenta una vez, y pesa lo que ocupa como texto', () => {
  const photo = (id, sizeBytes) => ({ id, width: 1, height: 1, sizeBytes });
  assert.deepEqual(photosToExport([{ photos: [photo('a', 300), photo('b', 600)] }, { photos: [photo('a', 300)] }, {}]), { count: 2, sizeBytes: 1200 });
  assert.deepEqual(photosToExport([]), { count: 0, sizeBytes: 0 });
});

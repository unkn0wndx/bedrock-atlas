// De dónde salen los libros, y cómo armar la mesa para tener la opción de nivel 30.

import { BOOK_CHESTS, ITEMS, TABLE, TRADE_EXPERIMENT_SINCE, TRADE_EXPERIMENT_UNSOLD } from '../../../../../core/guides/enchanting/data.mjs';
import { joinNames } from '../../../../../core/guides/enchanting/plan.mjs';
import { inVersion } from '../../../../../core/guides/version.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import FindOnMap from '../kit/FindOnMap.jsx';
import { SHELF_ICON, TABLE_ICON } from './icons.mjs';

const VILLAGE = { kind: 'structure', id: 'village', dim: 'overworld' };

/** @param {{ version: string, world: object|null, onFind: (place: object) => void, onVillagers: () => void }} props */
export function BooksCard({ version, world, onFind, onVillagers }) {
  const chests = BOOK_CHESTS.filter((p) => inVersion(p, version));
  const unsold = TRADE_EXPERIMENT_UNSOLD.map((id) => ITEMS[id]).filter((i) => inVersion(i, version));
  return (
    <section className="guide-card" aria-labelledby="enchanting-books">
      <h2 id="enchanting-books" className="guide-subtitle">
        De dónde salen los libros
      </h2>
      <ul className="enchanting-sources">
        <li>
          <p>
            <strong>Bibliotecario.</strong> Lo mejor si buscas uno en especial: también vende Reparación.
          </p>
          <div className="enchanting-source-actions">
            <button type="button" className="btn btn-sm" onClick={onVillagers}>
              Guía de aldeanos
            </button>
            <FindOnMap place={VILLAGE} world={world} onFind={onFind} />
          </div>
        </li>
        <li>
          <p>
            <strong>Mesa.</strong> Encanta un libro normal: sale algo al azar.
          </p>
        </li>
        <li>
          <p>
            <strong>Pesca.</strong> A veces sale un libro, incluso de los que la mesa no da.
          </p>
        </li>
        <li>
          <p>
            <strong>Cofres.</strong> Donde más salen es en la biblioteca de una fortaleza.
          </p>
          {world && (
            <div className="enchanting-source-actions">
              {chests.map((p) => (
                <FindOnMap key={p.id} place={p} world={world} onFind={onFind} />
              ))}
            </div>
          )}
        </li>
      </ul>
      <p>
        <strong>¿Te salió de un nivel más bajo?</strong> Une dos iguales en el yunque y sube uno: dos de nivel III hacen uno de nivel IV.
      </p>
      {inVersion({ since: TRADE_EXPERIMENT_SINCE }, version) && (
        <p className="enchanting-foot muted">
          Si tu mundo tiene prendido el experimento de intercambios de aldeanos, cada bioma vende libros distintos y Reparación solo la da el bibliotecario maestro del pantano. Los que son solo para {joinNames(unsold.map((i) => i.name.toLowerCase()))} ya no los vende nadie.
        </p>
      )}
    </section>
  );
}

// La mesa vista desde arriba: 5×5, con la mesa al centro, el hueco alrededor y las estanterías en
// el borde. Un lugar del borde queda libre: con 15 basta y por ahí se entra.
const PLAN = Array.from({ length: 25 }, (_, i) => {
  const [x, y] = [i % 5, Math.floor(i / 5)];
  if (x === 2 && y === 2) return 'table';
  if (x === 2 && y === 4) return 'door';
  return x === 0 || x === 4 || y === 0 || y === 4 ? 'shelf' : 'gap';
});

export function TableCard() {
  const { shelves, booksPerShelf, planksPerShelf, level, spends } = TABLE;
  return (
    <section className="guide-card" aria-labelledby="enchanting-table">
      <h2 id="enchanting-table" className="guide-subtitle">
        La mesa, a nivel {level}
      </h2>
      <div className="enchanting-table">
        <div className="enchanting-plan" role="img" aria-label={`Desde arriba: la mesa al centro, un bloque vacío alrededor y ${shelves} estanterías en el borde.`}>
          {PLAN.map((cell, i) => (
            <span key={i} data-cell={cell}>
              {cell === 'shelf' && <PixelIcon rows={SHELF_ICON} size={32} />}
              {cell === 'table' && <PixelIcon rows={TABLE_ICON} size={32} />}
            </span>
          ))}
        </div>
        <ol className="step-list">
          <li>
            <p>Pon la mesa y deja un bloque vacío a su alrededor. Ahí solo puede haber alfombra o nieve.</p>
          </li>
          <li>
            <p>
              Rodéala con {shelves} estanterías, a la altura de la mesa o un bloque más arriba. Son {shelves * booksPerShelf} libros y {shelves * planksPerShelf} tablones.
            </p>
          </li>
          <li>
            <p>
              Llega con {level} niveles y {spends} lapislázulis. La opción de abajo pide {level} niveles, pero solo gasta {spends}.
            </p>
          </li>
        </ol>
      </div>
      <p className="enchanting-foot muted">La mesa elige al azar. Úsala para el objeto o para libros, y completa lo que falte en el yunque. Si al objeto le sale algo que choca con lo que quieres, quítaselo antes en la afiladora: se lleva todos sus encantamientos.</p>
    </section>
  );
}


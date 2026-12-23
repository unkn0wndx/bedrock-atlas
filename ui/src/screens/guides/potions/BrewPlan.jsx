// La poción elegida: cómo la quieres, lo que necesitas y los pasos con cada receta dibujada.

import { useId } from 'react';
import Icon from '../../../components/Icon.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import {
  BASES,
  BATCH,
  BREW_SECONDS,
  FORMS,
  INGREDIENTS,
  MAX_BOTTLES,
  arrowSeconds,
  clock,
  effectById,
  hasEnough,
  parsePotionId,
  potionName,
  potionNeeds,
  potionSeconds,
  strengthsOf,
  toggleNeed,
  variantAvailability,
  variantVersions,
} from '../../../../../core/guides/potions/index.mjs';
import CheckList from '../kit/CheckList.jsx';
import Slot from '../kit/Slot.jsx';
import { versionNote } from './EffectPicker.jsx';
import { ITEM_ICONS, bottleIcon } from './icons.mjs';
import { slotLabel } from './slot-label.mjs';

const STRENGTH_LABELS = { normal: 'Normal', long: 'Más larga', strong: 'Más fuerte' };
const FORM_LABELS = { drink: 'Tomable', splash: 'Arrojadiza', lingering: 'Persistente' };
const FORM_HELP = {
  drink: 'Te la tomas y te hace efecto a ti.',
  splash: 'La lanzas y le llega a quien esté cerca, también a ti. Entre más lejos cae, menos dura.',
  lingering: 'La lanzas y deja una nube hasta 30 segundos. A quien entra le dura la cuarta parte.',
};
/** Curación y Daño no duran: en la nube hacen la mitad. */
const LINGERING_INSTANT = 'La lanzas y deja una nube hasta 30 segundos. A quien entra le hace la mitad del efecto.';
const QUICK_BOTTLES = [3, 9, 27];

/** Para usarlo a media frase: "verruga del Nether". */
const inSentence = (label) => label.charAt(0).toLowerCase() + label.slice(1);
const lasts = (seconds) => (seconds == null ? 'Al instante' : clock(seconds));

/** Preparaciones y tiempo: "6 preparaciones, 2 minutos en total". */
function workText({ brews, brewSeconds }) {
  const time = brewSeconds < 60 ? `${brewSeconds} segundos` : brewSeconds % 60 ? `${clock(brewSeconds)} minutos` : brewSeconds === 60 ? '1 minuto' : `${brewSeconds / 60} minutos`;
  return `${brews === 1 ? '1 preparación' : `${brews} preparaciones`} de ${BREW_SECONDS} segundos${brews === 1 ? '' : `: ${time} en total`}.`;
}

function batchText({ bottles, batches, spare }) {
  const base = batches === 1 ? '1 tanda' : `${batches} tandas`;
  if (!spare) return `${base} de ${BATCH}.`;
  const more = spare === 1 ? 'pon 1 botella más' : `pon ${spare} botellas más`;
  return `${base}. El puesto hace ${BATCH} con lo mismo: si quieres ${bottles + spare}, ${more}.`;
}

/**
 * @param {{
 *   memory: import('../../../../../core/guides/potions/memory.mjs').PotionsMemory,
 *   version: string, world: object|null, headingRef: import('react').Ref<HTMLHeadingElement>, picking: boolean,
 *   onChange: (patch: object) => void, onHave: (next: (have: Record<string, number>) => Record<string, number>) => void, onRepick: () => void,
 *   onFind: (place: import('../kit/FindOnMap.jsx').MapPlace) => void,
 * }} props
 */
export default function BrewPlan({ memory, version, world, headingRef, picking, onChange, onHave, onRepick, onFind }) {
  const { effect, form, bottles, have } = memory;
  const strength = variantAvailability(effect, memory.strength, version) === 'no' ? 'normal' : memory.strength;
  const info = effectById(effect);
  const plan = potionNeeds({ effect, strength, form, bottles, version, via: memory.via });

  const head = (
    <div className="potions-hero">
      <span className="slot slot-lg" aria-hidden="true">
        <PixelIcon rows={bottleIcon(effect, form)} size={48} />
      </span>
      <div className="potions-hero-text">
        <h2 ref={headingRef} tabIndex={-1}>
          {potionName({ effect, strength, form })}
        </h2>
        <p>{info.use}</p>
        {plan && (
          <p className="potions-time">
            {plan.seconds == null ? 'Hace efecto al instante' : `${form === 'splash' ? 'Dura hasta' : 'Dura'} ${clock(plan.seconds)}`}
            {info.variants[strength].unconfirmed && ' (sin confirmar en Bedrock)'}
          </p>
        )}
      </div>
      {!picking && (
        <button type="button" className="btn btn-sm potions-repick" onClick={onRepick}>
          Cambiar efecto
        </button>
      )}
    </div>
  );

  if (!plan) {
    return (
      <div className="potions-plan">
        <section className="guide-card">
          {head}
          <p className="notice notice-warn">
            <Icon name="warning" className="notice-icon" />
            {`Llega en la ${info.since}. En la ${version} todavía no se puede preparar.`}
          </p>
        </section>
      </div>
    );
  }

  const ticked = new Set(plan.items.filter((i) => hasEnough(have, i)).map((i) => i.id));
  return (
    <div className="potions-plan">
      <section className="guide-card">
        {head}
        {plan.experiment && (
          <p className="notice notice-warn">
            <Icon name="warning" className="notice-icon" />
            {`En la ${version} solo sale con el experimento “Drop 4 of 2026”, que se prende al crear o editar el mundo. Prenderlo quita los logros y ya no se apaga. Desde la ${info.since} viene en el juego.`}
          </p>
        )}
        <Options memory={memory} strength={strength} plan={plan} version={version} onChange={onChange} />
      </section>

      <section className="guide-card potions-needs" aria-labelledby="potions-needs">
        <div className="potions-card-head">
          <h2 id="potions-needs">Lo que necesitas</h2>
          <span className="potions-count" role="status">
            {ticked.size === plan.items.length ? 'Ya tienes todo' : `Tienes ${ticked.size} de ${plan.items.length}`}
          </span>
        </div>
        <CheckList
          items={plan.items.map((i) => ({ ...i, amount: i.amount ?? undefined, rows: ITEM_ICONS[i.id] }))}
          have={ticked}
          onToggle={(id) => onHave((prev) => toggleNeed(prev, plan.items.find((i) => i.id === id)))}
          world={world}
          onFind={onFind}
        />
      </section>

      <Steps plan={plan} version={version} />
      <CauldronTip effect={effect} strength={strength} />
    </div>
  );
}

function Options({ memory, strength, plan, version, onChange }) {
  const { effect, form } = memory;
  const ids = useId();
  const info = effectById(effect);
  const strengths = strengthsOf(effect);
  return (
    <div className="potions-options">
      {strengths.length > 1 ? (
        <Choice label="Duración y nivel">
          {strengths.map((s) => {
            const has = variantAvailability(effect, s, version);
            const { level, unconfirmed } = info.variants[s];
            const time = lasts(potionSeconds({ effect, strength: s, form, version }));
            const note = has === 'no' ? versionNote(has, variantVersions(effect, s).since) : [level, unconfirmed ? `~${time}` : time].filter(Boolean).join(' · ');
            return (
              <button key={s} type="button" aria-pressed={s === strength} disabled={has === 'no'} onClick={() => onChange({ strength: s })}>
                {STRENGTH_LABELS[s]}
                <small>{note}</small>
              </button>
            );
          })}
        </Choice>
      ) : (
        <p className="muted">Esta poción no se puede alargar ni hacer más fuerte.</p>
      )}

      <Choice label="Cómo se usa" help={form === 'lingering' && plan.seconds == null ? LINGERING_INSTANT : FORM_HELP[form]}>
        {FORMS.map((f) => (
          <button key={f} type="button" aria-pressed={f === form} onClick={() => onChange({ form: f })}>
            {FORM_LABELS[f]}
          </button>
        ))}
      </Choice>

      {plan.ways.length > 1 && (
        <Choice label="Se puede de dos formas">
          {plan.ways.map(({ via }) => (
            <button key={via} type="button" aria-pressed={via === plan.via} onClick={() => onChange({ via })}>
              <PixelIcon rows={ITEM_ICONS[via]} size={32} />
              Con {inSentence(INGREDIENTS[via].label)}
            </button>
          ))}
        </Choice>
      )}

      <div className="field">
        <label className="field-label" htmlFor={`${ids}-bottles`}>
          Cuántas botellas
        </label>
        <Bottles id={`${ids}-bottles`} help={`${ids}-batches`} value={plan.bottles} onChange={(n) => onChange({ bottles: n })} />
        <span className="field-help" id={`${ids}-batches`} role="status">
          {batchText(plan)}
        </span>
      </div>
    </div>
  );
}

function Choice({ label, help, children }) {
  const id = useId();
  return (
    <div className="field">
      <span className="field-label" id={id}>
        {label}
      </span>
      <div className="segmented potions-choice" role="group" aria-labelledby={id}>
        {children}
      </div>
      {help && <span className="field-help">{help}</span>}
    </div>
  );
}

function Bottles({ id, help, value, onChange }) {
  const set = (n) => onChange(Math.min(MAX_BOTTLES, Math.max(1, n)));
  return (
    <div className="potions-bottles">
      <div className="potions-stepper">
        <button type="button" className="btn potions-step" aria-label="Una botella menos" disabled={value <= 1} onClick={() => set(value - 1)}>
          −
        </button>
        <input
          id={id}
          className="input"
          inputMode="numeric"
          autoComplete="off"
          aria-describedby={help}
          value={value}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            // Con el 3 puesto, escribir un 9 encima da "39": se queda lo último que cabe.
            const typed = e.target.value.replace(/\D/g, '');
            if (typed) set(Number(typed) > MAX_BOTTLES ? Number(typed.slice(-1)) || MAX_BOTTLES : Number(typed));
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            e.preventDefault();
            set(value + (e.key === 'ArrowUp' ? 1 : -1));
          }}
        />
        <button type="button" className="btn potions-step" aria-label="Una botella más" disabled={value >= MAX_BOTTLES} onClick={() => set(value + 1)}>
          +
        </button>
      </div>
      {QUICK_BOTTLES.map((n) => (
        <button key={n} type="button" className="btn btn-sm" aria-pressed={value === n} aria-label={`${n} botellas`} onClick={() => set(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

/** El dibujo, el nombre y lo que dura una botella de un paso. */
function describe({ potion, form }, version) {
  const p = parsePotionId(potion);
  if (!p) return { rows: bottleIcon(potion, form), label: BASES[potion], note: potion === 'water' ? null : 'Sin efecto' };
  return { rows: bottleIcon(p.effect, form), label: potionName({ ...p, form }), note: lasts(potionSeconds({ ...p, form, version })) };
}

function Steps({ plan, version }) {
  const last = plan.bottles - (plan.batches - 1) * BATCH;
  const inFirst = Math.min(plan.bottles, BATCH);
  return (
    <section className="guide-card" aria-labelledby="potions-steps">
      <h2 id="potions-steps">Cómo se prepara</h2>
      <p className="muted">{workText(plan)}</p>
      <ol className="step-list">
        <li>
          <p className="potions-step-text">
            <strong>Carga el puesto.</strong> Pon el polvo de Blaze en su espacio: es el combustible. Abajo van {inFirst === 1 ? 'la botella' : `las ${inFirst} botellas`} de agua.
          </p>
        </li>
        {plan.steps.map((s, i) => {
          const base = describe(s.base, version);
          const item = INGREDIENTS[s.ingredient];
          const result = describe(s.result, version);
          return (
            <li key={i}>
              <div className="potions-step-body">
                <p className="potions-step-text">
                  Arriba pon <strong>1 {inSentence(item.label)}</strong> y espera a que termine.
                </p>
                <p className="visually-hidden">
                  {`De ${base.label} sale ${result.label}${result.note ? ` (${result.note})` : ''}.`}
                </p>
                <div className="potions-recipe" aria-hidden="true">
                  <Slot rows={base.rows} label={base.label} note="Abajo" />
                  <span className="potions-sign">
                    <Icon name="plus" size={20} />
                  </span>
                  <Slot rows={ITEM_ICONS[s.ingredient]} label={slotLabel(item.label)} note="Arriba" />
                  <span className="potions-sign">
                    <Icon name="arrowRight" size={20} />
                  </span>
                  <Slot rows={result.rows} label={result.label} note={result.note} />
                </div>
              </div>
            </li>
          );
        })}
        {plan.batches > 1 && (
          <li>
            <p className="potions-step-text">
              <strong>Repite todo {plan.batches} veces en total,</strong> una por tanda.
              {last < BATCH && ` En la última pon solo ${last === 1 ? '1 botella' : `${last} botellas`}.`}
            </p>
          </li>
        )}
      </ol>
    </section>
  );
}

function CauldronTip({ effect, strength }) {
  const seconds = arrowSeconds(effect, strength);
  return (
    <section className="guide-card potions-tip" aria-labelledby="potions-cauldron">
      <h2 id="potions-cauldron">También sirve en un caldero</h2>
      <p>
        En Bedrock puedes vaciar pociones iguales en un caldero: le caben 3. Con el caldero lleno mojas hasta 64 flechas de una vez.
        {seconds == null ? ' Cada flecha hace el efecto al pegar.' : ` Cada flecha da el efecto ${clock(seconds)}.`}
      </p>
    </section>
  );
}

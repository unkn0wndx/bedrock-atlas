// La poción elegida: cómo la quieres, lo que necesitas y los pasos con cada receta dibujada.

import { useId } from 'react';
import Icon from '../../../components/Icon.jsx';
import { tRich } from '../../../components/rich-text.js';
import { PixelIcon } from '../../../map/icons.jsx';
import { inSentence } from '../../../../../core/guides/names.mjs';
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
import { perLanguage, t, tn } from '../../../../../core/i18n/index.mjs';

const STRENGTH_LABELS = perLanguage(() => ({ normal: t('Normal'), long: t('Más larga'), strong: t('Más fuerte') }));
const FORM_LABELS = perLanguage(() => ({ drink: t('Tomable'), splash: t('Arrojadiza'), lingering: t('Persistente') }));
const FORM_HELP = perLanguage(() => ({
  drink: t('Te la tomas y te hace efecto a ti.'),
  splash: t('La lanzas y le llega a quien esté cerca, también a ti. Entre más lejos cae, menos dura.'),
  lingering: t('La lanzas y deja una nube hasta 30 segundos. A quien entra le dura la cuarta parte.'),
}));
/** Curación y Daño no duran: en la nube hacen la mitad. */
const LINGERING_INSTANT = perLanguage(() => t('La lanzas y deja una nube hasta 30 segundos. A quien entra le hace la mitad del efecto.'));
const QUICK_BOTTLES = [3, 9, 27];

const lasts = (seconds) => (seconds == null ? t('Al instante') : clock(seconds));

/** Preparaciones y tiempo: "6 preparaciones, 2 minutos en total". */
function workText({ brews, brewSeconds }) {
  if (brews === 1) return t('1 preparación de {seconds} segundos.', { seconds: BREW_SECONDS });
  const minutes = brewSeconds / 60;
  const time = minutes < 1 ? tn(brewSeconds, '{n} segundo', '{n} segundos') : Number.isInteger(minutes) ? tn(minutes, '{n} minuto', '{n} minutos') : t('{clock} minutos||clock: "1:20"', { clock: clock(brewSeconds) });
  return t('{brews} preparaciones de {seconds} segundos: {time} en total.', { brews, seconds: BREW_SECONDS, time });
}

function batchText({ bottles, batches, spare }) {
  if (!spare) return tn(batches, '{n} tanda de {size}.', '{n} tandas de {size}.', { size: BATCH });
  const more = tn(spare, 'El puesto hace {size} con lo mismo: si quieres {total}, pon {n} botella más.', 'El puesto hace {size} con lo mismo: si quieres {total}, pon {n} botellas más.', { size: BATCH, total: bottles + spare });
  return `${tn(batches, '{n} tanda.', '{n} tandas.')} ${more}`;
}

/** "Dura 3:00". La arrojadiza dura menos entre más lejos cae. */
function durationText({ seconds }, form, unconfirmed) {
  if (seconds == null) return t('Hace efecto al instante');
  const time = clock(seconds);
  if (form === 'splash') return unconfirmed ? t('Dura hasta {time} (sin confirmar en Bedrock)', { time }) : t('Dura hasta {time}', { time });
  return unconfirmed ? t('Dura {time} (sin confirmar en Bedrock)', { time }) : t('Dura {time}', { time });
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
        {plan && <p className="potions-time">{durationText(plan, form, info.variants[strength].unconfirmed)}</p>}
      </div>
      {!picking && (
        <button type="button" className="btn btn-sm potions-repick" onClick={onRepick}>
          {t('Cambiar efecto')}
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
            {t('Llega en la {since}. En la {version} todavía no se puede preparar.', { since: info.since, version })}
          </p>
        </section>
      </div>
    );
  }

  const ticked = new Set(plan.items.filter((i) => hasEnough(have, i)).map((i) => i.id));
  return (
    <div className="potions-plan">
      <div className="potions-half">
        <section className="guide-card">
          {head}
          {plan.experiment && (
            <p className="notice notice-warn">
              <Icon name="warning" className="notice-icon" />
              {t('En la {version} solo sale con el experimento «Drop 4 of 2026», que se prende al crear o editar el mundo. Prenderlo quita los logros y ya no se apaga. Desde la {since} viene en el juego.', { version, since: info.since })}
            </p>
          )}
          <Options memory={memory} strength={strength} plan={plan} version={version} onChange={onChange} />
        </section>

        <section className="guide-card potions-needs" aria-labelledby="potions-needs">
          <div className="potions-card-head">
            <h2 id="potions-needs">{t('Lo que necesitas')}</h2>
            <span className="potions-count" role="status">
              {ticked.size === plan.items.length ? t('Ya tienes todo') : t('Tienes {done} de {total}', { done: ticked.size, total: plan.items.length })}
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
      </div>

      <div className="potions-half">
        <Steps plan={plan} version={version} />
        <CauldronTip effect={effect} strength={strength} />
      </div>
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
        <Choice label={t('Duración y nivel')}>
          {strengths.map((s) => {
            const has = variantAvailability(effect, s, version);
            const { level, unconfirmed } = info.variants[s];
            const time = lasts(potionSeconds({ effect, strength: s, form, version }));
            const note = has === 'no' ? versionNote(has, variantVersions(effect, s).since) : [level, unconfirmed ? `~${time}` : time].filter(Boolean).join(' · ');
            return (
              <button key={s} type="button" aria-pressed={s === strength} disabled={has === 'no'} onClick={() => onChange({ strength: s })}>
                {STRENGTH_LABELS()[s]}
                <small>{note}</small>
              </button>
            );
          })}
        </Choice>
      ) : (
        <p className="muted">{t('Esta poción no se puede alargar ni hacer más fuerte.')}</p>
      )}

      <Choice label={t('Cómo se usa')} help={form === 'lingering' && plan.seconds == null ? LINGERING_INSTANT() : FORM_HELP()[form]}>
        {FORMS.map((f) => (
          <button key={f} type="button" aria-pressed={f === form} onClick={() => onChange({ form: f })}>
            {FORM_LABELS()[f]}
          </button>
        ))}
      </Choice>

      {plan.ways.length > 1 && (
        <Choice label={t('Se puede de dos formas')}>
          {plan.ways.map(({ via }) => (
            <button key={via} type="button" aria-pressed={via === plan.via} onClick={() => onChange({ via })}>
              <PixelIcon rows={ITEM_ICONS[via]} size={32} />
              {t('Con {label}', { label: inSentence(INGREDIENTS()[via].label) })}
            </button>
          ))}
        </Choice>
      )}

      <div className="field">
        <label className="field-label" htmlFor={`${ids}-bottles`}>
          {t('Cuántas botellas')}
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
        <button type="button" className="btn potions-step" aria-label={t('Una botella menos')} disabled={value <= 1} onClick={() => set(value - 1)}>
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
        <button type="button" className="btn potions-step" aria-label={t('Una botella más')} disabled={value >= MAX_BOTTLES} onClick={() => set(value + 1)}>
          +
        </button>
      </div>
      {QUICK_BOTTLES.map((n) => (
        <button key={n} type="button" className="btn btn-sm" aria-pressed={value === n} aria-label={tn(n, '{n} botella', '{n} botellas')} onClick={() => set(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

/** El dibujo, el nombre y lo que dura una botella de un paso. */
function describe({ potion, form }, version) {
  const p = parsePotionId(potion);
  if (!p) return { rows: bottleIcon(potion, form), label: BASES()[potion], note: potion === 'water' ? null : t('Sin efecto') };
  return { rows: bottleIcon(p.effect, form), label: potionName({ ...p, form }), note: lasts(potionSeconds({ ...p, form, version })) };
}

function Steps({ plan, version }) {
  const last = plan.bottles - (plan.batches - 1) * BATCH;
  const inFirst = Math.min(plan.bottles, BATCH);
  return (
    <section className="guide-card" aria-labelledby="potions-steps">
      <h2 id="potions-steps">{t('Cómo se prepara')}</h2>
      <p className="muted">{workText(plan)}</p>
      <ol className="step-list">
        <li>
          <p className="potions-step-text">
            <strong>{t('Carga el puesto.')}</strong>{' '}
            {tn(inFirst, 'Pon el polvo de Blaze en su espacio: es el combustible. Abajo va la botella de agua.', 'Pon el polvo de Blaze en su espacio: es el combustible. Abajo van las {n} botellas de agua.')}
          </p>
        </li>
        {plan.steps.map((s, i) => {
          const base = describe(s.base, version);
          const item = INGREDIENTS()[s.ingredient];
          const result = describe(s.result, version);
          return (
            <li key={i}>
              <div className="potions-step-body">
                <p className="potions-step-text">{tRich('Arriba pon <b>1 {ingredient}</b> y espera a que termine.', { ingredient: inSentence(item.label) })}</p>
                <p className="visually-hidden">
                  {result.note
                    ? t('De {base} sale {result} ({note}).', { base: base.label, result: result.label, note: result.note })
                    : t('De {base} sale {result}.', { base: base.label, result: result.label })}
                </p>
                <div className="potions-recipe" aria-hidden="true">
                  <Slot rows={base.rows} label={base.label} note={t('Abajo')} />
                  <span className="potions-sign">
                    <Icon name="plus" size={20} />
                  </span>
                  <Slot rows={ITEM_ICONS[s.ingredient]} label={slotLabel(item.label)} note={t('Arriba')} />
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
              {tRich('<b>Repite todo {batches} veces en total,</b> una por tanda.', { batches: plan.batches })}
              {last < BATCH && ` ${tn(last, 'En la última pon solo {n} botella.', 'En la última pon solo {n} botellas.')}`}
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
      <h2 id="potions-cauldron">{t('También sirve en un caldero')}</h2>
      <p>
        {t('En Bedrock puedes vaciar pociones iguales en un caldero: le caben 3. Con el caldero lleno mojas hasta 64 flechas de una vez.')}{' '}
        {seconds == null ? t('Cada flecha hace el efecto al pegar.') : t('Cada flecha da el efecto {time}.||time: "0:22"', { time: clock(seconds) })}
      </p>
    </section>
  );
}

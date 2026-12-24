// "Pegar una lista": pegas tus coordenadas, una por renglón, revisas cómo se leyeron y se guardan
// todas juntas. Los datos de cada renglón y lo que se avisa están en ui/src/map/paste-list.mjs.

import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { MARKER_BATCH_MAX, MARKER_CATEGORIES } from '../../../../core/api/contract.mjs';
import Modal, { useRequestClose } from '../../components/Modal.jsx';
import { Icon } from '../../map/icons.jsx';
import { correctedText, PASTE_MAX, pendingReason, pendingSummary, pendingText, readRows, reviewRows } from '../../map/paste-list.mjs';
import { DIM_LABELS, MARKER_CATEGORY_LABELS } from '../../map/structure-types.mjs';
import { NAME_MAX, limitHint } from '../../map/text-limits.mjs';
import SignedNumberInput from './SignedNumberInput.jsx';
import './paste-list.css';
import { formatNumber, perLanguage, t, tn } from '../../../../core/i18n/index.mjs';

const EXAMPLE = perLanguage(() => [t('Base 120 64 -340'), 'Nether', t('Portal: 15, 64, -42')].join('\n'));

const Options = ({ of }) =>
  Object.entries(of).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));

const categoryOptions = () => Object.fromEntries(MARKER_CATEGORIES.map((c) => [c, MARKER_CATEGORY_LABELS()[c]]));

function CancelButton({ children, ...rest }) {
  const requestClose = useRequestClose();
  return (
    <button type="button" className="btn btn-outline" onClick={requestClose} {...rest}>
      {children}
    </button>
  );
}

function Coord({ axis, id, value, error, onChange }) {
  return (
    <div className="field paste-coord">
      <label className="paste-label" htmlFor={id}>
        {axis}
      </label>
      <SignedNumberInput id={id} axis={axis} className="input" value={value} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={onChange} />
      {error && (
        <small id={`${id}-error`} className="field-error">
          {error}
        </small>
      )}
    </div>
  );
}

/** Un lugar de la lista. Solo se vuelve a dibujar si cambia algo suyo: pueden ser cientos. */
const Row = memo(function Row({ row, position, included, fallbackName, errorX, errorY, errorZ, warning, onEdit }) {
  const id = useId();
  const set = (patch) => onEdit(row.id, patch);
  return (
    <li className="paste-row" role="group" aria-label={t('Lugar {position}: {name}', { position, name: row.name.trim() || fallbackName })} data-out={included ? undefined : true}>
      <label className="paste-check">
        <input type="checkbox" checked={included} onChange={(e) => set({ choice: e.target.checked })} aria-describedby={warning ? `${id}-warning` : undefined} />
        <span className="visually-hidden">{t('Agregar este lugar')}</span>
      </label>
      <div className="paste-fields">
        <label className="field paste-name">
          <span className="paste-label">{t('Nombre')}</span>
          <input type="text" className="input" value={row.name} maxLength={NAME_MAX} placeholder={fallbackName} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <Coord axis="X" id={`${id}-x`} value={row.x} error={included && errorX} onChange={(x) => set({ x })} />
        <Coord axis="Y" id={`${id}-y`} value={row.y} error={included && errorY} onChange={(y) => set({ y })} />
        <Coord axis="Z" id={`${id}-z`} value={row.z} error={included && errorZ} onChange={(z) => set({ z })} />
        <label className="field paste-dim">
          <span className="paste-label">{t('Dimensión')}</span>
          <select className="select" value={row.dim} onChange={(e) => set({ dim: e.target.value })}>
            <Options of={DIM_LABELS()} />
          </select>
        </label>
        <label className="field paste-category">
          <span className="paste-label">{t('Categoría')}</span>
          <select className="select" value={row.category} onChange={(e) => set({ category: e.target.value })}>
            <Options of={categoryOptions()} />
          </select>
        </label>
        <p className="paste-source">{row.source}</p>
        {warning && (
          <p id={`${id}-warning`} className="paste-warning">
            <Icon name="warning" size={16} />
            {warning}
          </p>
        )}
      </div>
    </li>
  );
});

/**
 * @param {{
 *   text: string,  lo que ya trae: lo que se pegó en un buscador o lo que quedó sin entender
 *   dim: 'overworld'|'nether'|'end',  la que se ve en el mapa
 *   markers: import('../../../../core/api/contract.mjs').Marker[],  los del mundo, de todas las dimensiones
 *   onSave: (list: object[], leftover: { text: string, lines: number }) => Promise<void>,  si falla, no se guardó ninguno
 *   onClose: () => void,
 * }} props
 */
export default function PasteListDialog({ text: startText, dim: startDim, markers, onSave, onClose }) {
  const [text, setText] = useState(startText);
  const [dim, setDim] = useState(startDim);
  const [first] = useState(() => (startText.trim() ? readRows(startText, { dim: startDim }) : { rows: [], pending: [] }));
  const [rows, setRows] = useState(first.rows);
  /** Lo que no se entendió: se corrige en su propio campo. */
  const [pending, setPending] = useState(first.pending);
  const [leftover, setLeftover] = useState(() => pendingText(first.pending, startDim));
  const [step, setStep] = useState(first.rows.length ? 'review' : 'paste');
  const [problem, setProblem] = useState(null);
  const [said, setSaid] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef(null);
  const id = useId();

  const review = useMemo(() => reviewRows(rows, markers), [rows, markers]);
  const chosen = review.filter((r) => r.included);
  const outside = review.length - chosen.length;
  const [onEdit] = useState(() => (rowId, patch) => setRows((list) => list.map((r) => (r.id === rowId ? { ...r, ...patch } : r))));

  // Al pasar de un paso a otro, el foco va a lo primero que hay que hacer.
  const stepRef = useRef(step);
  useEffect(() => {
    if (stepRef.current === step) return;
    stepRef.current = step;
    boxRef.current?.querySelector(step === 'paste' ? 'textarea' : '.paste-summary')?.focus();
  }, [step]);

  function read(e) {
    e.preventDefault();
    const next = readRows(text, { dim, before: rows });
    if (!next.rows.length) {
      setProblem(text.trim() ? t('No se entendió ningún lugar. Pon cada uno en su renglón, con su nombre y dos o tres números: Base 120 64 -340.') : t('Pega o escribe tu lista.'));
      boxRef.current?.querySelector('textarea')?.focus();
      return;
    }
    setProblem(null);
    setRows(next.rows);
    setPending(next.pending);
    setLeftover(pendingText(next.pending, dim));
    setStep('review');
  }

  /** Lo que no se entendió, ya corregido: lo que ahora sí se entiende pasa a la lista. */
  function readAgain() {
    const next = readRows(leftover, { dim, keep: rows });
    setText(correctedText(text, pending, leftover, dim));
    const added = next.rows.length - rows.length;
    setRows(next.rows);
    setPending(next.pending);
    setLeftover(pendingText(next.pending, dim));
    setSaid(added ? tn(added, 'Se agregó {n} lugar al final de la lista.', 'Se agregaron {n} lugares al final de la lista.') : t('Sigue sin entenderse.'));
    if (!next.pending.length) boxRef.current?.querySelector('.paste-summary')?.focus();
  }

  async function save(e) {
    e.preventDefault();
    if (chosen.some((r) => r.bad)) {
      setError(t('Corrige las coordenadas marcadas o quita esos lugares.'));
      boxRef.current?.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const left = readRows(leftover, { dim });
      await onSave(chosen.map((r) => r.input), { text: leftover, lines: left.rows.length + left.pending.length });
    } catch (err) {
      setError(t('No se guardó ninguno: {error}', { error: String(err?.message ?? err) }));
      setBusy(false);
    }
  }

  const pasting = step === 'paste';
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Pegar una lista')}
      lead={pasting ? t('Copia tus coordenadas de donde las tengas anotadas y pégalas aquí, una por renglón. Antes de guardar ves cómo se leyeron.') : t('Corrige lo que haga falta y quita la marca de lo que no quieras. Solo se guarda en esta app, no en tu mundo.')}
      showClose
      busy={busy}
      dirty={pasting ? text.trim() !== startText.trim() : rows.length > 0}
      wide={!pasting}
      initialFocus={pasting ? 'textarea' : '.paste-summary'}
    >
      {pasting ? (
        <form className="modal-form" ref={boxRef} onSubmit={read} noValidate>
          <div className="field">
            <label className="field-label" htmlFor={`${id}-text`}>
              {t('Tu lista')}
            </label>
            <textarea
              id={`${id}-text`}
              className="input input-mono paste-text"
              rows={9}
              value={text}
              maxLength={PASTE_MAX}
              placeholder={EXAMPLE()}
              spellCheck={false}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? `${id}-problem` : `${id}-help`}
              onChange={(e) => {
                setText(e.target.value);
                setProblem(null);
              }}
            />
            {problem ? (
              <p id={`${id}-problem`} className="field-error" role="alert">
                {problem}
              </p>
            ) : (
              <p id={`${id}-help`} className="field-help">
                {limitHint(text.length, PASTE_MAX) ?? t('Dos números son X y Z; tres, X, Y y Z. Un renglón que diga Nether o End vale para los que siguen. Hasta {max} lugares.', { max: formatNumber(MARKER_BATCH_MAX) })}
              </p>
            )}
          </div>
          <label className="field paste-default-dim">
            <span className="field-label">{t('Dimensión de los que no dicen otra')}</span>
            <select className="select" value={dim} onChange={(e) => setDim(e.target.value)}>
              <Options of={DIM_LABELS()} />
            </select>
          </label>
          <div className="modal-actions">
            <CancelButton>{t('Cancelar')}</CancelButton>
            <button type="submit" className="btn btn-primary">
              {t('Revisar la lista')}
            </button>
          </div>
        </form>
      ) : (
        <form className="modal-form" ref={boxRef} onSubmit={save} noValidate>
          <div className="paste-top">
            <p className="paste-summary" tabIndex={-1}>
              {tn(chosen.length, 'Se va a agregar {n} lugar.', 'Se van a agregar {n} lugares.')}
              {outside > 0 && ` ${tn(outside, '{n} queda fuera: no tiene la marca.', '{n} quedan fuera: no tienen la marca.')}`}
              {pending.length > 0 && ` ${pendingSummary(pending)}`}
            </p>
            <label className="paste-all">
              <span>{t('Categoría para todos')}</span>
              <select
                className="select"
                value=""
                onChange={(e) => {
                  const category = e.target.value;
                  setRows((list) => list.map((r) => ({ ...r, category })));
                }}
              >
                <option value="" disabled>
                  {t('Elegir…')}
                </option>
                <Options of={categoryOptions()} />
              </select>
            </label>
          </div>
          <ul className="paste-rows">
            {rows.map((row, i) => {
              const { included, fallbackName, errors, warning } = review[i];
              return <Row key={row.id} row={row} position={i + 1} included={included} fallbackName={fallbackName} errorX={errors.x} errorY={errors.y} errorZ={errors.z} warning={warning} onEdit={onEdit} />;
            })}
          </ul>
          {(pending.length > 0 || leftover) && (
            <section className="paste-pending" aria-labelledby={`${id}-pending`}>
              <label className="field-label" id={`${id}-pending`} htmlFor={`${id}-leftover`}>
                {tn(pending.length, '{n} renglón sin agregar', '{n} renglones sin agregar')}
              </label>
              <p className="field-help">{pendingReason(pending)}</p>
              <textarea id={`${id}-leftover`} className="input input-mono paste-text" rows={Math.min(8, leftover.split('\n').length + 1)} value={leftover} spellCheck={false} onChange={(e) => setLeftover(e.target.value)} />
              <button type="button" className="btn btn-sm" onClick={readAgain}>
                {t('Leer otra vez')}
              </button>
            </section>
          )}
          <p className="visually-hidden" role="status">
            {said}
          </p>
          <div className="modal-actions">
            {error && (
              <p className="field-error paste-error" role="alert">
                {error}
              </p>
            )}
            <button type="button" className="btn btn-outline paste-back" disabled={busy} onClick={() => setStep('paste')}>
              {t('Volver al texto')}
            </button>
            <CancelButton disabled={busy}>{t('Cancelar')}</CancelButton>
            <button type="submit" className="btn btn-primary" disabled={busy || !chosen.length}>
              {busy ? t('Guardando…') : tn(chosen.length, 'Guardar {n} marcador', 'Guardar {n} marcadores')}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

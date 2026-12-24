// Campos que comparten "Agregar mundo" y "Editar": dónde juegas, un texto con su error y la
// versión del juego (de la lista o escrita).

import { useId } from 'react';
import { OTHER_VERSION, PLATFORM_CHOICES } from './world-form.js';
import { t } from '../../../../core/i18n/index.mjs';

function FieldError({ id, text }) {
  if (!text) return null;
  return (
    <span id={id} className="field-error">
      {text}
    </span>
  );
}

/** Ids para aria-describedby, sin los vacíos. */
const describedBy = (...ids) => ids.filter(Boolean).join(' ') || undefined;

/**
 * Campo de texto con su etiqueta, ayuda y error.
 * @param {{
 *   label: string, value: string, onChange: (value: string) => void,
 *   error?: string, help?: import('react').ReactNode, inputRef?: object, disabled?: boolean, className?: string,
 *   children?: import('react').ReactNode,   algo más debajo de la ayuda (p. ej. la semilla ya convertida)
 *   [prop: string]: any,                    lo demás va al <input>
 * }} props
 */
export function TextField({ label, value, onChange, error, help, inputRef, className = '', children, ...input }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        {...input}
        ref={inputRef}
        id={id}
        className={`input ${className}`}
        type="text"
        value={value}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(help && `${id}-help`, error && `${id}-error`)}
        onChange={(e) => onChange(e.target.value)}
      />
      {help && (
        <span id={`${id}-help`} className="field-help">
          {help}
        </span>
      )}
      {children}
      <FieldError id={`${id}-error`} text={error} />
    </div>
  );
}

/**
 * ¿Dónde juegas? Un botón por plataforma (radios de verdad: las flechas cambian la elegida).
 * @param {{ value: string|null, onChange: (platform: string) => void, error?: string, groupRef?: object, disabled?: boolean, help?: string }} props
 */
export function PlatformField({ value, onChange, error, groupRef, disabled, help }) {
  const id = useId();
  return (
    <fieldset ref={groupRef} className="choice-group" disabled={disabled} aria-describedby={describedBy(help && `${id}-help`, error && `${id}-error`)}>
      <legend className="field-label">{t('¿Dónde juegas?')}</legend>
      <div className="platform-grid">
        {PLATFORM_CHOICES().map((p) => (
          <label key={p.id} className="choice platform-choice">
            <input type="radio" name={id} value={p.id} checked={value === p.id} onChange={() => onChange(p.id)} />
            <span>{p.label}</span>
          </label>
        ))}
      </div>
      {help && (
        <span id={`${id}-help`} className="field-help">
          {help}
        </span>
      )}
      <FieldError id={`${id}-error`} text={error} />
    </fieldset>
  );
}

/**
 * Versión del juego: una de la lista o, con "Mi versión no está en la lista", escrita.
 * @param {{
 *   options: string[], value: { choice: string, custom: string }, onChange: (value: { choice: string, custom: string }) => void,
 *   error?: string, inputRef?: object, disabled?: boolean, help?: string,
 * }} props
 */
export function VersionField({ options, value, onChange, error, inputRef, disabled, help }) {
  const id = useId();
  const other = value.choice === OTHER_VERSION;
  return (
    <>
      <div className="field">
        <label htmlFor={id} className="field-label">
          {t('Versión del juego')}
        </label>
        <select
          id={id}
          className="select"
          value={value.choice}
          disabled={disabled}
          aria-describedby={help ? `${id}-help` : undefined}
          onChange={(e) => onChange({ ...value, choice: e.target.value })}
        >
          {options.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
          <option value={OTHER_VERSION}>{t('Mi versión no está en la lista')}</option>
        </select>
        {help && (
          <span id={`${id}-help`} className="field-help">
            {help}
          </span>
        )}
      </div>
      {other && (
        <TextField
          label={t('Escribe tu versión')}
          help={t('Como sale en el juego, por ejemplo 26.70. Si no la sabes, déjala vacía.')}
          value={value.custom}
          onChange={(custom) => onChange({ ...value, custom })}
          error={error}
          inputRef={inputRef}
          disabled={disabled}
          inputMode="decimal"
          maxLength={20}
        />
      )}
    </>
  );
}

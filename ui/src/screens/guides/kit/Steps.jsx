// i18n: archivo sin textos
// Pasos con su título en negritas.

/**
 * @template {{ title: string, text: string }} S
 * @param {{ steps: readonly S[], after?: (step: S) => import('react').ReactNode }} props  after: algo más
 *   debajo de un paso, como un botón
 */
export default function Steps({ steps, after }) {
  return (
    <ol className="step-list">
      {steps.map((s) => (
        <li key={s.title}>
          <div className="step-body">
            <p>
              <strong>{s.title}</strong> {s.text}
            </p>
            {after?.(s)}
          </div>
        </li>
      ))}
    </ol>
  );
}

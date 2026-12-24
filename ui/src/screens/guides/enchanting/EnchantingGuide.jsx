// Encantamientos: eliges un objeto y lo que le quieres poner, y salen el orden en el yunque que
// gasta menos niveles y lo que hay que juntar. Los datos y las cuentas están en
// core/guides/enchanting.

import { useEffect, useMemo, useRef, useState } from 'react';
import { choiceFor, cleanChoices, combosFor, knownItem, optionsFor, picksIn, setLevel, setMade, setPicks, setUses, toggleHave, togglePick } from '../../../../../core/guides/enchanting/choices.mjs';
import { ENCHANTMENTS, ITEMS } from '../../../../../core/guides/enchanting/data.mjs';
import { anvilPlan, booksNeeded } from '../../../../../core/guides/enchanting/plan.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { inVersion } from '../../../../../core/guides/version.mjs';
import CheckList from '../kit/CheckList.jsx';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import SummaryBar from '../kit/SummaryBar.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import AnvilCard from './AnvilCard.jsx';
import EnchantPicker from './EnchantPicker.jsx';
import ItemPicker from './ItemPicker.jsx';
import { BooksCard, TableCard } from './SourceCards.jsx';
import { ANVIL_ICON, BOOK_ICON, GUIDE_ICON, LEVELS_ICON } from './icons.mjs';
import { levels, planSummary } from './text.js';
import './enchanting.css';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';

/** Versiones donde aparece algo de esta guía. */
const MILESTONES = perLanguage(() => [...new Set([...Object.values(ITEMS()), ...Object.values(ENCHANTMENTS())].flatMap((x) => x.since ?? []))]);

const openWith = (choices, params) => (knownItem(params.item) ? { ...choices, item: params.item } : choices);

/**
 * @param {import('../registry.js').GuideProps} props  params: { item } de ITEMS ("sword")
 */
export default function EnchantingGuide({ world, params, back, onFind, onOpenGuide }) {
  const { title, summary } = gameGuide('enchanting');
  const frame = useGuideVersion(world, MILESTONES());
  const { version } = frame;
  const [choices, change] = useGuideMemory(world?.id, 'enchanting', cleanChoices, params, openWith);
  const [picking, setPicking] = useState(false);
  const headRef = useRef(null);
  const pickerRef = useRef(null);
  const anvilRef = useRef(null);
  const focusNext = useRef(null);

  const item = choices.item && inVersion(ITEMS()[choices.item], version) ? choices.item : null;
  const choice = choiceFor(choices, item);
  const picks = useMemo(() => picksIn(choice.picks, version), [choice.picks, version]);
  const plan = useMemo(() => anvilPlan(picks, choice.uses, choice.made), [picks, choice.uses, choice.made]);
  const open = picking || !item;

  // El botón que se tocó desaparece: el foco pasa a lo que salió en su lugar.
  useEffect(() => {
    if (focusNext.current === 'head') headRef.current?.focus();
    if (focusNext.current === 'picker') (pickerRef.current?.querySelector('[aria-pressed="true"]') ?? pickerRef.current)?.focus();
    focusNext.current = null;
  }, [open, item]);

  const pickItem = (id) => {
    focusNext.current = 'head';
    setPicking(false);
    change((c) => ({ ...c, item: id }));
  };
  const openPicker = () => {
    focusNext.current = 'picker';
    setPicking(true);
  };

  const books = booksNeeded(picks, version);
  const needs = [
    ...books.map((b) => ({ id: b.id, label: t('Libro de {label}', { label: b.label }), amount: b.amount > 1 ? b.amount : undefined, rows: BOOK_ICON, note: b.note, places: b.places })),
    { id: 'anvil', label: t('Yunque'), rows: ANVIL_ICON, note: t('3 bloques de hierro y 4 lingotes: 31 lingotes en total. Se va gastando con el uso.') },
    ...(plan?.possible ? [{ id: 'levels', label: levels(plan.total), rows: LEVELS_ICON, note: plan.steps.length > 1 ? t('No los necesitas todos juntos: el paso más caro pide {maxStep}.', { maxStep: plan.maxStep }) : t('Los del único paso.') }] : []),
  ];
  const have = new Set([...choice.have, ...(choices.anvil ? ['anvil'] : [])]);
  const got = needs.filter((n) => have.has(n.id)).length;

  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={frame} back={back}>
      {open ? (
        <ItemPicker ref={pickerRef} item={item} version={version} onPick={pickItem} onClose={item ? () => pickItem(item) : null} />
      ) : (
        <EnchantPicker
          key={item}
          headRef={headRef}
          item={item}
          options={optionsFor(item, choice.picks, version)}
          picks={picks}
          combos={combosFor(item, version)}
          onToggle={(id) => change((c) => togglePick(c, item, id))}
          onLevel={(id, level) => change((c) => setLevel(c, item, id, level))}
          onPicks={(next) => change((c) => setPicks(c, item, next))}
          onChangeItem={openPicker}
        />
      )}

      {!open && plan && <SummaryBar text={planSummary(plan)} button={plan.possible ? t('Ver el orden') : t('Ver qué hacer')} target={anvilRef} />}

      <div className="page-group enchanting-below">
        {!open && plan && (
          <div className="guide-columns">
            <AnvilCard
              key={item}
              headRef={anvilRef}
              item={item}
              plan={plan}
              picks={picks}
              uses={choice.uses}
              made={choice.made}
              onUses={(uses) => change((c) => setUses(c, item, uses))}
              onMade={(id, times) => change((c) => setMade(c, item, id, times))}
              onRemove={(ids) => change((c) => setPicks(c, item, Object.fromEntries(Object.entries(choiceFor(c, item).picks).filter(([id]) => !ids.includes(id)))))}
            />
            <section className="guide-card enchanting-needs" aria-labelledby="enchanting-needs">
              <div className="enchanting-card-head">
                <h2 id="enchanting-needs" className="guide-subtitle">
                  {t('Lo que necesitas')}
                </h2>
                <span className="muted">
                  {t('{done} de {total}||lo que ya tienes de una lista', { done: got, total: needs.length })}
                </span>
              </div>
              <CheckList items={needs} have={have} onToggle={(id) => change((c) => toggleHave(c, item, id))} world={world} onFind={onFind} />
            </section>
          </div>
        )}

        <div className="guide-columns">
          <BooksCard version={version} world={world} onFind={onFind} onVillagers={() => onOpenGuide('villagers', { want: 'enchanted_book' })} />
          <TableCard />
        </div>
      </div>
    </GuideFrame>
  );
}

// Encantamientos: eliges un objeto y lo que le quieres poner, y salen el orden en el yunque que
// gasta menos niveles y lo que hay que juntar. Los datos y las cuentas están en
// core/guides/enchanting.

import { useEffect, useMemo, useRef, useState } from 'react';
import { choiceFor, cleanChoices, combosFor, knownItem, optionsFor, picksIn, setLevel, setPicks, setUses, toggleHave, togglePick } from '../../../../../core/guides/enchanting/choices.mjs';
import { ENCHANTMENTS, ITEMS } from '../../../../../core/guides/enchanting/data.mjs';
import { anvilPlan, booksNeeded } from '../../../../../core/guides/enchanting/plan.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { inVersion } from '../../../../../core/guides/version.mjs';
import CheckList from '../kit/CheckList.jsx';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import AnvilCard from './AnvilCard.jsx';
import EnchantPicker from './EnchantPicker.jsx';
import ItemPicker from './ItemPicker.jsx';
import { BooksCard, TableCard } from './SourceCards.jsx';
import { ANVIL_ICON, BOOK_ICON, GUIDE_ICON, LEVELS_ICON } from './icons.mjs';
import { levels } from './text.js';
import './enchanting.css';

const { title, summary } = gameGuide('enchanting');

/** Versiones donde aparece algo de esta guía. */
const MILESTONES = [...new Set([...Object.values(ITEMS), ...Object.values(ENCHANTMENTS)].flatMap((x) => x.since ?? []))];

// Con qué se abrió ya se aplicó: al volver del mapa no pisa el objeto que elegiste después.
const applied = new WeakSet();

/**
 * @param {import('../registry.js').GuideProps} props  params: { item } de ITEMS ("sword")
 */
export default function EnchantingGuide({ world, params, onBack, onFind, onOpenGuide }) {
  const frame = useGuideVersion(world, MILESTONES);
  const { version } = frame;
  const [choices, change] = useGuideMemory(world?.id, 'enchanting', cleanChoices);
  const [picking, setPicking] = useState(false);
  const headRef = useRef(null);
  const pickerRef = useRef(null);
  const focusNext = useRef(null);

  const wanted = knownItem(params?.item);
  useEffect(() => {
    if (!wanted || applied.has(params)) return;
    applied.add(params);
    change((c) => ({ ...c, item: wanted }));
  }, [wanted, params, change]);

  const item = choices.item && inVersion(ITEMS[choices.item], version) ? choices.item : null;
  const choice = choiceFor(choices, item);
  const picks = useMemo(() => picksIn(choice.picks, version), [choice.picks, version]);
  const plan = useMemo(() => anvilPlan(picks, choice.uses), [picks, choice.uses]);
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
    ...books.map((b) => ({ id: b.id, label: `Libro de ${b.label}`, amount: b.amount > 1 ? b.amount : undefined, rows: BOOK_ICON, note: b.note, places: b.places })),
    { id: 'anvil', label: 'Yunque', rows: ANVIL_ICON, note: '3 bloques de hierro y 4 lingotes: 31 lingotes en total. Se va gastando con el uso.' },
    ...(plan?.possible ? [{ id: 'levels', label: levels(plan.total), rows: LEVELS_ICON, note: plan.steps.length > 1 ? `No los necesitas todos juntos: el paso más caro pide ${plan.maxStep}.` : 'Los del único paso.' }] : []),
  ];
  const have = new Set([...choice.have, ...(choices.anvil ? ['anvil'] : [])]);
  const got = needs.filter((n) => have.has(n.id)).length;

  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={frame} onBack={onBack}>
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

      {!open && plan && (
        <div className="guide-columns">
          <AnvilCard
            item={item}
            plan={plan}
            picks={picks}
            uses={choice.uses}
            onUses={(uses) => change((c) => setUses(c, item, uses))}
            onRemove={(ids) => change((c) => setPicks(c, item, Object.fromEntries(Object.entries(choiceFor(c, item).picks).filter(([id]) => !ids.includes(id)))))}
          />
          <section className="guide-card enchanting-needs" aria-labelledby="enchanting-needs">
            <div className="enchanting-card-head">
              <h2 id="enchanting-needs" className="guide-subtitle">
                Lo que necesitas
              </h2>
              <span className="muted">
                {got} de {needs.length}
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
    </GuideFrame>
  );
}

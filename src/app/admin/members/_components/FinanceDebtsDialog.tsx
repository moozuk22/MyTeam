'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import type { getClubFinance } from '@/lib/clubFinance';
import { lockCategoryPageScroll } from './categoryModalScroll';
import FinanceDebtGroups from './FinanceDebtGroups';
import styles from './FinanceDashboard.module.css';

type Debt = Awaited<ReturnType<typeof getClubFinance>>['debts'][number];
export default function FinanceDebtsDialog({ debts, renderDebt, onClose, grouped = false }: {
  grouped?: boolean; debts: Debt[]; renderDebt: (debt: Debt) => ReactNode; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const searchId = useId();
  const [search, setSearch] = useState('');
  const [coach, setCoach] = useState('');
  const [group, setGroup] = useState('');
  const coaches = [...new Map(debts.flatMap(debt => debt.coaches ?? []).map(item => [item.id, item])).values()].sort((a,b) => a.name.localeCompare(b.name, 'bg'));
  const groups = [...new Map(debts.flatMap(debt => debt.groups ?? []).filter(item => item.coachGroupId === coach).map(item => [item.id, item])).values()].sort((a,b) => a.name.localeCompare(b.name, 'bg'));
  const query = search.trim().toLocaleLowerCase('bg');
  const filtered = debts.filter(debt => debt.name.toLocaleLowerCase('bg').includes(query) && (!coach || debt.coaches?.some(item => item.id === coach)) && (!coach || !group || debt.groups?.some(item => item.id === group && item.coachGroupId === coach)));
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    searchInput.current?.focus();
    const unlock = lockCategoryPageScroll(document.body, document.documentElement, window);
    return () => {
      element?.close();
      unlock();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({preventScroll:true});
    };
  }, []);
  return <dialog ref={dialog} className={`${styles.categoriesDialog} ${styles.debtsDialog}`} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    }}>
    <header className={styles.dialogHeader}><h2 id={titleId}>{grouped ? 'Задължения по треньори и групи' : 'Задължения към клуба'}</h2><button type="button" aria-label="Затвори списъка" onClick={onClose}><X size={18} /></button></header>
    <label className={styles.debtSearch} htmlFor={searchId}><span>Търси състезател</span><span><Search size={18} aria-hidden="true" /><input ref={searchInput} id={searchId} type="search" placeholder="Име на състезател…" value={search} onChange={event => setSearch(event.target.value)} /></span></label>
    {!grouped && <div className={styles.debtFilters}>
      <label>Треньор<select aria-label="Треньор" value={coach} onChange={event => { setCoach(event.target.value); setGroup(''); }}><option value="">Всички треньори</option>{coaches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Персонализирана група<select aria-label="Персонализирана група" disabled={!coach} value={group} onChange={event => setGroup(event.target.value)}><option value="">{coach ? 'Всички групи' : 'Първо изберете треньор'}</option>{groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    </div>}
    <p className={styles.debtResults} role="status">{filtered.length} от {debts.length} състезатели · По азбучен ред</p>
    {grouped ? <FinanceDebtGroups debts={filtered} renderDebt={renderDebt} /> : <ul className={`${styles.debtList} ${styles.debtsDialogList}`}>{filtered.map(renderDebt)}</ul>}
    {!filtered.length && <p className={styles.empty}>Няма намерени състезатели.</p>}
  </dialog>;
}

"use client";

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { getClubFinance } from '@/lib/clubFinance';
import styles from './FinanceDashboard.module.css';

type Debt = Awaited<ReturnType<typeof getClubFinance>>['debts'][number];
export function financeDebtTotal(debts: Debt[]) {
  const cents = debts.reduce((sum, debt) => sum + (debt.amount === null ? 0 : Math.round(Number(debt.amount) * 100)), 0);
  const amount = new Intl.NumberFormat('bg-BG', { style: 'currency', currency: 'EUR' }).format(cents / 100);
  return `${debts.some(debt => debt.amount === null) ? '≥ ' : ''}${amount}`;
}
export function groupFinanceDebts(debts: Debt[]) {
  const coaches = new Map<string, { id:string; name:string; debts:Debt[] }>();
  for (const debt of debts) {
    const memberships = debt.coaches?.length ? debt.coaches : [{id:'unassigned',name:'Без треньор'}];
    for (const coach of memberships) {
      const entry = coaches.get(coach.id) ?? {...coach,debts:[]};
      entry.debts.push(debt);
      coaches.set(coach.id,entry);
    }
  }
  return [...coaches.values()].sort((a,b) => a.name.localeCompare(b.name,'bg')).map(coach => {
    const groups = new Map<string, {id:string;name:string;debts:Debt[]}>();
    for (const debt of coach.debts) {
      const memberships = debt.groups?.filter(group => group.coachGroupId === coach.id) ?? [];
      for (const group of memberships.length ? memberships : [{id:'unassigned',name:'Без персонализирана група'}]) {
        const entry = groups.get(group.id) ?? {id:group.id,name:group.name,debts:[]};
        entry.debts.push(debt);
        groups.set(group.id,entry);
      }
    }
    return {...coach,groups:[...groups.values()].sort((a,b) => a.name.localeCompare(b.name,'bg'))};
  });
}

export default function FinanceDebtGroups({debts,renderDebt}:{debts:Debt[];renderDebt:(debt:Debt)=>ReactNode}) {
  const [openCoach,setOpenCoach] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const prefix = useId();
  return <div className={styles.debtCoachList}>{groupFinanceDebts(debts).map(coach => {
    const open = openCoach === coach.id;
    return <section className={styles.debtCoach} key={coach.id}>
      <h3><button type="button" aria-expanded={open} aria-controls={`${prefix}-${coach.id}`} onClick={() => setOpenCoach(open ? null : coach.id)}><span>{coach.name}<small>{coach.debts.length} състезатели</small><strong className={styles.debtGroupTotal}>Задължения: {financeDebtTotal(coach.debts)}</strong></span><ChevronDown size={18} aria-hidden="true" style={{transform:open?'rotate(180deg)':undefined}} /></button></h3>
      <div id={`${prefix}-${coach.id}`} className={styles.debtExpansion} data-open={open} inert={!open} aria-hidden={!open}><div>{coach.groups.map(group => {
        const key = JSON.stringify([coach.id, group.id]);
        const groupOpen = openGroups.has(key);
        const groupId = `${prefix}-${coach.id}-${group.id}`;
        return <section className={styles.debtGroup} key={group.id}>
          <h4><button type="button" aria-expanded={groupOpen} aria-controls={groupId} onClick={() => setOpenGroups(current => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
          })}><span>{group.name}<small>{group.debts.length} състезатели</small><strong className={styles.debtGroupTotal}>Задължения: {financeDebtTotal(group.debts)}</strong></span><ChevronDown size={16} aria-hidden="true" /></button></h4>
          <div id={groupId} className={styles.debtExpansion} data-open={groupOpen} inert={!groupOpen} aria-hidden={!groupOpen}><div><ul className={styles.debtList}>{group.debts.map(renderDebt)}</ul></div></div>
        </section>;
      })}</div></div>
    </section>;
  })}</div>;
}

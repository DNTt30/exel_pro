import { useEffect, useState } from 'react';
import * as api from '../services/api';
import { DEFAULT_PAYROLL_RULES } from '../utils/payrollRules';

// Dùng chung 1 lần tải cho cả phiên; lỗi (chưa chạy SQL, mất mạng) → dùng mặc định 10 / 17:30.
let cache = null;
let pending = null;
const listeners = new Set();

export function setPayrollRulesCache(rules) {
  cache = rules;
  listeners.forEach(fn => fn(rules));
}

export function usePayrollRules() {
  const [rules, setRules] = useState(cache || DEFAULT_PAYROLL_RULES);
  useEffect(() => {
    listeners.add(setRules);
    if (!cache) {
      pending = pending || api.getPayrollRules().then(r => { setPayrollRulesCache(r); return r; }).catch(() => DEFAULT_PAYROLL_RULES).finally(() => { pending = null; });
    }
    return () => listeners.delete(setRules);
  }, []);
  return rules;
}

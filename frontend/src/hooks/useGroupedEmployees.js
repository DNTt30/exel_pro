import { useMemo } from 'react';
import { useStore } from '../store/useStore';
import { WEEK_DAYS } from '../data/constants';
import { getCoveringStore } from '../utils/shiftHelper';
import { canPickStore } from '../lib/authSession';
import { visibleDeptIds } from '../utils/dataScope';
import { useShallow } from 'zustand/react/shallow';

const splitDepts = (deptStr) =>
  String(deptStr || '')
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean);

export function useGroupedEmployees(search, filterDept, filterRole, weekSchedule = null, cycleDates = null) {
  const { employees, user, stores, schedule } = useStore(
    useShallow((s) => ({
      employees: s.employees,
      user: s.user,
      stores: s.stores,
      schedule: s.schedule
    }))
  );
  const pickStore = canPickStore(user);

  const groupedEmps = useMemo(() => {
    let filtered = employees;

    if (search) {
      const s = search.toLowerCase();
      filtered = filtered.filter((e) => e.name.toLowerCase().includes(s) || e.id.toLowerCase().includes(s));
    }

    if (filterRole !== 'ALL') {
      filtered = filtered.filter((e) => (e.role || e.type) === filterRole);
    }

    const allowed = new Set(visibleDeptIds(user, stores, employees));
    const userFirstDept = splitDepts(user?.dept)[0] || 'ALL';
    const requested =
      filterDept === 'ALL' || (filterDept && allowed.has(filterDept))
        ? filterDept
        : userFirstDept;
    const effectiveFilterDept = pickStore ? filterDept : (requested || 'ALL');

    const groups = {};
    filtered.forEach((emp) => {
      const empDepts = splitDepts(emp.dept);
      const depts = empDepts.length > 0 ? empDepts : [emp.dept || ''];

      if (effectiveFilterDept && effectiveFilterDept !== 'ALL') {
        if (depts.includes(effectiveFilterDept)) {
          if (!groups[effectiveFilterDept]) groups[effectiveFilterDept] = [];
          groups[effectiveFilterDept].push({ ...emp, isBorrowedTo: null });
          return;
        }

        // Kiểm tra mượn nhân sự chi viện sang effectiveFilterDept (theo tuần hoặc theo cả chu kỳ 26-25)
        let hasCovering = false;
        if (weekSchedule) {
          const empSched = weekSchedule[emp.id] || {};
          hasCovering = WEEK_DAYS.some((d) => getCoveringStore(empSched[d]) === effectiveFilterDept);
        }
        if (!hasCovering && Array.isArray(cycleDates) && cycleDates.length > 0) {
          hasCovering = cycleDates.some(
            (cd) => getCoveringStore(schedule?.[cd.weekKey]?.[emp.id]?.[cd.dayKey]) === effectiveFilterDept
          );
        }
        if (hasCovering) {
          if (!groups[effectiveFilterDept]) groups[effectiveFilterDept] = [];
          if (!groups[effectiveFilterDept].some((e) => e.id === emp.id && e.isBorrowedTo === effectiveFilterDept)) {
            groups[effectiveFilterDept].push({ ...emp, isBorrowedTo: effectiveFilterDept });
          }
        }
        return;
      }

      // Chế độ ALL: gán mỗi nhân viên vào 1 cửa hàng chính (ưu tiên cửa hàng trong phạm vi quản lý) để không nhân đôi dòng
      const primaryDept = pickStore
        ? depts[0]
        : (depts.find((d) => allowed.has(d)) || depts[0]);
      if (!groups[primaryDept]) groups[primaryDept] = [];
      groups[primaryDept].push({ ...emp, isBorrowedTo: null });
    });

    if (effectiveFilterDept && effectiveFilterDept !== 'ALL') {
      const filteredGroups = {};
      if (groups[effectiveFilterDept]) {
        filteredGroups[effectiveFilterDept] = groups[effectiveFilterDept];
      }
      return filteredGroups;
    }

    if (!pickStore) {
      const scoped = {};
      Object.keys(groups).forEach((k) => {
        if (allowed.has(k)) scoped[k] = groups[k];
      });
      return scoped;
    }
    return groups;
  }, [employees, search, filterDept, filterRole, pickStore, user, weekSchedule, cycleDates, schedule, stores]);

  return groupedEmps;
}

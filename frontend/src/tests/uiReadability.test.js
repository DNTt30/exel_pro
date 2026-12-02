import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '..');
const listJsx = (dir) => readdirSync(dir).flatMap((name) => {
  const p = join(dir, name);
  if (statSync(p).isDirectory()) return name === 'tests' ? [] : listJsx(p);
  return p.endsWith('.jsx') ? [p] : [];
});

describe('Độ dễ đọc giao diện (người ít dùng công nghệ, chủ yếu dùng điện thoại)', () => {
  it('không dùng chữ nhỏ hơn 10px ở bất kỳ màn hình nào', () => {
    const offenders = listJsx(SRC).filter((f) => /text-\[(?:[1-8]|9)px\]/.test(readFileSync(f, 'utf8')));
    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
  });

  it('trang nhân viên (trừ bảng lịch dày) không dùng chữ 10px', () => {
    const files = ['pages/employee/EmployeeHome.jsx', 'pages/employee/EmployeeTimesheet.jsx', 'pages/employee/EmployeeFeedback.jsx', 'pages/employee/EmployeeProfile.jsx', 'components/employee/MonthConfirmCard.jsx'];
    const offenders = files.filter((f) => /text-\[10px\]/.test(readFileSync(join(SRC, f), 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('Trang chủ nhân viên giữ nút bấm đủ lớn cho ngón tay', () => {
    const home = readFileSync(join(SRC, 'pages/employee/EmployeeHome.jsx'), 'utf8');
    expect(home).not.toMatch(/min-h-(?:8|9|10)\b/);
    expect(home).toContain('Ca tiếp theo của bạn');
  });
});

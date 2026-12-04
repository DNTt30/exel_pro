import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import StoreWeekSchedule from '../components/schedule/StoreWeekSchedule';
import { WEEK_DAYS } from '../data/constants';
const days = cell => Object.fromEntries(WEEK_DAYS.map(d => [d, cell]));

it('hiện cả 7 ngày trong tuần, dòng của mình lên đầu, OFF và đăng ký chưa chốt', () => {
  const html = renderToStaticMarkup(<StoreWeekSchedule week="2026-10-19" userId="c" groupedEmployees={{ A: [{ id: 'a', name: 'An' }, { id: 'b', name: 'Bình' }, { id: 'c', name: 'Chi' }] }} schedule={{ a: days('off'), b: days('14-22'), c: days({ shift: '22-6', registered: true }) }} />);
  for (const d of WEEK_DAYS) expect(html).toContain(`>${d}<`);
  expect(html).toContain('19/10');
  expect(html).toContain('25/10');
  expect(html.indexOf('Chi')).toBeLessThan(html.indexOf('An'));
  expect(html).toContain('>Bạn<');
  expect(html).toContain('OFF');
  expect(html).toContain('border-dashed');
  expect((html.match(/14-22/g) || []).length).toBeGreaterThanOrEqual(7);
});

it('người chi viện chỉ hiện ngày hỗ trợ cửa hàng này; ca đi hỗ trợ nơi khác có dấu *', () => {
  const html = renderToStaticMarkup(<StoreWeekSchedule week="2026-10-19" groupedEmployees={{ A: [{ id: 'a', name: 'An' }, { id: 'b', name: 'Bình', isBorrowedTo: 'A' }, { id: 'c', name: 'Chi', isBorrowedTo: 'A' }] }} schedule={{ a: days('6-14_B'), b: { T2: '14-22_A' }, c: days('6-14') }} />);
  expect(html).toContain('6-14*');
  expect(html).toContain('Bình');
  expect(html).toContain('Hỗ trợ');
  expect(html).not.toContain('Chi');
});

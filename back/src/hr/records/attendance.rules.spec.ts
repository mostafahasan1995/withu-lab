import { attendanceDuration } from './attendance.rules';

describe('attendanceDuration', () => {
  it('is the gap between entry and exit: 09:00 to 17:30 = 08:30', () => {
    expect(attendanceDuration('09:00', '17:30')).toBe('08:30');
  });

  it('pads hours and minutes: 08:05 to 08:50 = 00:45', () => {
    expect(attendanceDuration('08:05', '08:50')).toBe('00:45');
  });

  it('crosses the hour: 09:45 to 11:15 = 01:30', () => {
    expect(attendanceDuration('09:45', '11:15')).toBe('01:30');
  });

  it('is the same for a reversed pair (Carbon diff is absolute)', () => {
    expect(attendanceDuration('17:30', '09:00')).toBe('08:30');
  });
});

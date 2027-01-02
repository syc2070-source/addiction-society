import { LoginLimiter, MAX_PER_ACCOUNT, MAX_PER_PLACE } from './login-limiter';

describe('login limiter (SOC-ADDICT-12 ■4)', () => {
  it('blocks a place after five tries and opens again after 15 minutes', () => {
    const l = new LoginLimiter();
    for (let i = 0; i < MAX_PER_PLACE; i += 1) l.take('1.1.1.1', 'a', i);
    expect(() => l.take('1.1.1.1', 'b', 10)).toThrow();
    expect(() => l.take('2.2.2.2', 'a', 10)).not.toThrow();
    expect(() => l.take('1.1.1.1', 'b', 15 * 60_000 + 10)).not.toThrow();
  });

  it('blocks an account tried from many places', () => {
    const l = new LoginLimiter();
    for (let i = 0; i < MAX_PER_ACCOUNT; i += 1) l.take(`p${i}`, 'a', i);
    expect(() => l.take('new', 'a', 100)).toThrow();
  });

  it('forgets the failures after a good login', () => {
    const l = new LoginLimiter();
    for (let i = 0; i < 4; i += 1) l.take('p', 'a', i);
    l.clear('p', 'a');
    for (let i = 0; i < 4; i += 1) l.take('p', 'a', i);
  });
});

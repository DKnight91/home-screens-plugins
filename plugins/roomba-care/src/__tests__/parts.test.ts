import { describe, it, expect } from 'vitest';
import { selectParts, toPart, partName, remainingText, dueText, isPartSensor, type HAState } from '../parts';

const prime = (id: string, state: string, attrs: Record<string, unknown>): HAState => ({
  entity_id: `sensor.roomba_max_prime_part_${id}`,
  state,
  attributes: { part_id: id, count_type: 'hr', unit_of_measurement: 'h', ...attrs },
});

const states: HAState[] = [
  prime('filter', '12', { friendly_name: 'Roomba Max Maintenance – High-Efficiency Filter', count_used: 48, level: 'soon' }),
  prime('main_brush', '200', { friendly_name: 'Roomba Max Maintenance – Main Brush(es)', count_used: 100 }),
  prime('bag', '0', { friendly_name: 'Roomba Max Maintenance – Dust Bag', count_type: 'evacs', unit_of_measurement: 'evacuations', count_used: 30, level: 'due' }),
  prime('side_brush', 'unavailable', { friendly_name: 'Roomba Max Maintenance – Edge sweeping brush' }),
  { entity_id: 'sensor.roomba_max_battery', state: '90', attributes: { unit_of_measurement: '%' } },
  { entity_id: 'sensor.vac_filter_remaining_hours', state: '5', attributes: { friendly_name: 'Vac Maintenance – Filter', used: 0.95, level: 'soon' } },
];

describe('selectParts', () => {
  it('finds part sensors, skips unavailable ones and orders by urgency', () => {
    const parts = selectParts(states, {});
    expect(parts.map((p) => p.name)).toEqual(['Dust Bag', 'Filter', 'High-Efficiency Filter', 'Main Brush(es)']);
  });
  it('honours the filter text', () => {
    expect(selectParts(states, { entityFilter: 'roomba_max' })).toHaveLength(3);
  });
  it('uses an explicit list in its own order', () => {
    const parts = selectParts(states, { entities: 'sensor.roomba_max_prime_part_main_brush, sensor.nope, sensor.roomba_max_prime_part_filter' });
    expect(parts.map((p) => p.name)).toEqual(['Main Brush(es)', 'High-Efficiency Filter']);
  });
});

describe('toPart', () => {
  it('works out the share left from count_used', () => {
    expect(toPart(states[1], 15)!.fraction).toBeCloseTo(200 / 300);
  });
  it('prefers the tracker share when present', () => {
    expect(toPart(states[5], 15)!.fraction).toBeCloseTo(0.05);
  });
  it('derives a level when Roomba+ gives none', () => {
    const p = toPart(prime('x', '5', { count_used: 95 }), 15)!;
    expect(p.level).toBe('soon');
    expect(toPart(prime('x', '0', { count_used: 95 }), 15)!.level).toBe('due');
  });
  it('treats Classic remaining_hours sensors as parts', () => {
    expect(isPartSensor(states[5])).toBe(true);
    expect(isPartSensor(states[4])).toBe(false);
  });
});

describe('text', () => {
  it('names parts', () => {
    expect(partName({ entity_id: 'sensor.vac_brush_remaining_hours', state: '1', attributes: {} })).toBe('Brushes');
  });
  it('formats what is left', () => {
    expect(remainingText(toPart(states[0], 15)!)).toBe('12 h left');
    expect(remainingText(toPart(states[2], 15)!)).toBe('Replace now');
    expect(remainingText(toPart(prime('p', '3', { unit_of_measurement: 'routines' }), 15)!)).toBe('3 runs left');
  });
  it('formats the due date', () => {
    const now = new Date(2026, 11, 18, 15);
    const p = toPart(prime('x', '5', { due: '2026-12-30' }), 15)!;
    expect(dueText(p, now)).toBe('due in 12 days');
    expect(dueText({ ...p, due: new Date(2026, 11, 18, 9) }, now)).toBe('due today');
  });
});

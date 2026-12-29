import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { withCurrentRoomType } from './room-edit-options';

test('room edits retain existing types absent from the active catalog', () => {
  assert.deepEqual(withCurrentRoomType(['Classroom', 'Lab'], 'Auditorium'), ['Classroom', 'Lab', 'Auditorium']);
  assert.deepEqual(withCurrentRoomType(['Classroom', 'Lab'], 'Lab'), ['Classroom', 'Lab']);
  assert.deepEqual(withCurrentRoomType(['Classroom'], ''), ['Classroom']);
  assert.deepEqual(withCurrentRoomType(['lab'], 'Lab'), ['lab', 'Lab']);
});

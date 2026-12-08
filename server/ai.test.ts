import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPendingActionFromToolCall,
  executeConfirmedAction,
  normalizeAudioMimeType,
  normalizeImageMimeType,
  stripMarkdownForSpeech,
} from './ai.ts';
import * as store from './store.ts';

test('buildPendingActionFromToolCall extracts exam details for Friday and requires confirmation', () => {
  const state = store.getAcademicState(store.DEFAULT_USER_ID);
  // 2026-12-08 is Tuesday -> viernes is 2026-12-11
  const tuesday = new Date(2026, 11, 8);
  const { pendingAction, errorText } = buildPendingActionFromToolCall(
    'propose_create_exam',
    {
      subjectName: 'Matemáticas',
      title: 'Examen Tema 4',
      examDate: 'viernes',
      description: 'Tema 4',
    },
    state,
    tuesday
  );

  assert.equal(errorText, undefined);
  assert.ok(pendingAction);
  assert.equal(pendingAction.status, 'pending');
  assert.equal(pendingAction.actionType, 'create_exam');
  assert.equal(pendingAction.payload.subjectName, 'Matemáticas');
  assert.equal(pendingAction.payload.examDate, '2026-12-11');
});

test('buildPendingActionFromToolCall asks clarifying question when date is missing', () => {
  const state = store.getAcademicState(store.DEFAULT_USER_ID);
  const { pendingAction, errorText } = buildPendingActionFromToolCall(
    'propose_create_exam',
    {
      subjectName: 'Matemáticas',
      title: 'Examen Tema 4',
      examDate: '',
    },
    state,
    new Date(2026, 11, 8)
  );

  assert.equal(pendingAction, null);
  assert.ok(errorText?.includes('fecha'));
});

test('executeConfirmedAction writes and verifies task creation and deletion', () => {
  const state = store.getAcademicState(store.DEFAULT_USER_ID);
  const { pendingAction } = buildPendingActionFromToolCall(
    'propose_create_task',
    {
      subjectName: 'Tecnología',
      title: 'Entrega práctica circuitos',
      dueDate: 'jueves',
      taskType: 'entrega',
    },
    state,
    new Date(2026, 11, 8)
  );

  assert.ok(pendingAction);
  const result = executeConfirmedAction(store.DEFAULT_USER_ID, pendingAction);
  assert.equal(result.ok, true);

  const afterState = store.getAcademicState(store.DEFAULT_USER_ID);
  const created = afterState.tasks.find((t) => t.title === 'Entrega práctica circuitos');
  assert.ok(created);
  assert.equal(created.dueDate, '2026-12-10');

  // Cleanup test task so seed state stays clean
  const deleted = store.deleteTask(store.DEFAULT_USER_ID, created.id);
  assert.equal(deleted, true);
});

test('normalizeAudioMimeType strips codec suffixes and handles Safari/Chrome audio formats', () => {
  assert.equal(normalizeAudioMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(normalizeAudioMimeType('audio/mp4;codecs=mp4a.40.2'), 'audio/mp4');
  assert.equal(normalizeAudioMimeType('audio/ogg; codecs=opus'), 'audio/ogg');
  assert.equal(normalizeAudioMimeType('audio/wav'), 'audio/wav');
  assert.equal(normalizeAudioMimeType('application/octet-stream'), 'audio/webm');
});

test('normalizeImageMimeType normalizes standard and mobile camera image MIME types', () => {
  assert.equal(normalizeImageMimeType('image/jpg'), 'image/jpeg');
  assert.equal(normalizeImageMimeType('image/png; charset=utf-8'), 'image/png');
  assert.equal(normalizeImageMimeType('image/webp'), 'image/webp');
  assert.equal(normalizeImageMimeType('image/heic'), 'image/heic');
  assert.equal(normalizeImageMimeType('application/octet-stream'), 'image/jpeg');
});

test('stripMarkdownForSpeech removes markdown syntax and formats arrows for natural reading', () => {
  const spoken = stripMarkdownForSpeech('### Ideas\n* **Sinónimos:** *profesora* $\\rightarrow$ *docente*.');
  assert.equal(spoken.includes('**'), false);
  assert.equal(spoken.includes('###'), false);
  assert.equal(spoken.includes('$'), false);
  assert.ok(spoken.includes('pasa a'));
});

test('updateConversation assigns and clears subject folder tags cleanly', () => {
  const conv = store.createConversation(store.DEFAULT_USER_ID, 'Repaso Platón');
  const assigned = store.updateConversation(store.DEFAULT_USER_ID, conv.id, {
    subjectName: 'Filosofía',
  });
  assert.equal(assigned?.subjectName, 'Filosofía');

  const cleared = store.updateConversation(store.DEFAULT_USER_ID, conv.id, {
    subjectName: null,
  });
  assert.equal(cleared?.subjectName, null);

  assert.equal(store.deleteConversation(store.DEFAULT_USER_ID, conv.id), true);
});

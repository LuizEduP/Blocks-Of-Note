/* ============================================
   tasks.test.js — Testes da Lógica de Tarefas
   Testa o TasksStorage real (shared/tasks-storage-supabase.js) em modo offline
   ============================================ */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// --- Mocks ---

const localStorageMock = (() => {
    let store = {};
    return {
        getItem: vi.fn((key) => store[key] ?? null),
        setItem: vi.fn((key, value) => { store[key] = String(value); }),
        removeItem: vi.fn((key) => { delete store[key]; }),
        clear: vi.fn(() => { store = {}; }),
        get length() { return Object.keys(store).length; },
        key: vi.fn((i) => Object.keys(store)[i] ?? null),
    };
})();
Object.defineProperty(global, 'localStorage', { value: localStorageMock });

global.Toast = { show: vi.fn() };
// Sem usuário logado: o módulo trabalha só com o localStorage
global.Auth = { getUser: () => null };
global.SupabaseClient = { isAvailable: () => false, getClient: () => null };
vi.spyOn(console, 'error').mockImplementation(() => {});

// Carrega um módulo IIFE do front como global
function loadModule(file, globalName) {
    const code = fs.readFileSync(path.resolve(__dirname, '../public/shared', file), 'utf-8');
    eval(code.replace(`const ${globalName} =`, `globalThis.${globalName} =`));
}

loadModule('storage.js', 'Storage');
loadModule('sync.js', 'SyncEngine');
loadModule('tasks-storage-supabase.js', 'TasksStorage');

const { getTasks, saveTasks, createTask, updateTask, deleteTaskById, getTaskById } = TasksStorage;

// --- Tests ---

describe('Tasks Data Layer', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
    });

    describe('getTasks / getTaskById', () => {
        it('deve retornar array vazio quando não há tarefas', () => {
            expect(getTasks()).toEqual([]);
        });

        it('deve retornar tarefas salvas', () => {
            const data = [{ id: '1', title: 'Tarefa 1', urgency: 'medium' }];
            saveTasks(data);
            expect(getTasks()).toEqual(data);
        });

        it('deve encontrar tarefa por ID', () => {
            const task = createTask({ title: 'Encontrável' });
            expect(getTaskById(task.id).title).toBe('Encontrável');
        });

        it('deve retornar null para ID inexistente', () => {
            expect(getTaskById('inexistente')).toBeNull();
        });
    });

    describe('createTask', () => {
        it('deve criar tarefa com todos os campos', () => {
            const task = createTask({
                title: 'Comprar pão',
                date: '2026-05-25',
                time: '14:00',
                location: 'Padaria',
                description: 'Pão francês',
                urgency: 'high',
            });
            expect(task.title).toBe('Comprar pão');
            expect(task.date).toBe('2026-05-25');
            expect(task.time).toBe('14:00');
            expect(task.location).toBe('Padaria');
            expect(task.description).toBe('Pão francês');
            expect(task.urgency).toBe('high');
            expect(task.done).toBe(false);
            expect(task.createdAt).toBeDefined();
            expect(task.updatedAt).toBeDefined();
        });

        it('deve usar valores padrão para campos opcionais', () => {
            const task = createTask({ title: 'Mínima' });
            expect(task.date).toBe('');
            expect(task.time).toBe('');
            expect(task.location).toBe('');
            expect(task.description).toBe('');
            expect(task.urgency).toBe('medium');
        });

        it('deve gerar IDs únicos', () => {
            const t1 = createTask({ title: 'A' });
            const t2 = createTask({ title: 'B' });
            expect(t1.id).not.toBe(t2.id);
        });

        it('deve persistir no localStorage', () => {
            createTask({ title: 'Persistente' });
            expect(getTasks().length).toBe(1);
            expect(JSON.parse(localStorage.getItem('my_3d_tasks'))[0].title).toBe('Persistente');
        });
    });

    describe('updateTask', () => {
        it('deve atualizar campos da tarefa', () => {
            const task = createTask({ title: 'Original', urgency: 'low' });
            const updated = updateTask(task.id, { title: 'Editada', urgency: 'high' });
            expect(updated).toBe(true);
            const found = getTaskById(task.id);
            expect(found.title).toBe('Editada');
            expect(found.urgency).toBe('high');
        });

        it('deve marcar tarefa como concluída', () => {
            const task = createTask({ title: 'Fazer' });
            updateTask(task.id, { done: true });
            expect(getTaskById(task.id).done).toBe(true);
        });

        it('deve retornar false para ID inexistente', () => {
            expect(updateTask('inexistente', { title: 'Ghost' })).toBe(false);
        });
    });

    describe('deleteTaskById', () => {
        it('deve remover tarefa existente', () => {
            const task = createTask({ title: 'Remover' });
            expect(getTasks().length).toBe(1);
            deleteTaskById(task.id);
            expect(getTasks().length).toBe(0);
        });

        it('deve preservar outras tarefas', () => {
            const t1 = createTask({ title: 'T1' });
            createTask({ title: 'T2' });
            deleteTaskById(t1.id);
            expect(getTasks().length).toBe(1);
            expect(getTasks()[0].title).toBe('T2');
        });
    });

    describe('Schema da tarefa', () => {
        it('deve ter os campos que o Hub e o Supabase usam', () => {
            const task = createTask({ title: 'Schema Test' });
            for (const field of ['id', 'title', 'date', 'time', 'location', 'description', 'urgency', 'done', 'createdAt', 'updatedAt']) {
                expect(task).toHaveProperty(field);
            }
        });

        it('deve ter urgência válida', () => {
            const validUrgencies = ['low', 'medium', 'high', 'extra'];
            const task = createTask({ title: 'Urgência' });
            expect(validUrgencies).toContain(task.urgency);
        });
    });
});

import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { TasksModule } from './tasks.module';
import { tasksEnvSchema } from './config/tasks.config';
import 'dotenv/config';

async function main(): Promise<void> {
  const config = loadConfig(tasksEnvSchema);
  await bootstrapService({
    module: TasksModule.register(config), name: 'tasks', title: 'Élevage Manager : service tasks',
    description: 'Tâches de la ferme assignées à l\u2019équipe : échéances, répétition, suivi.',
    port: config.TASKS_PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();

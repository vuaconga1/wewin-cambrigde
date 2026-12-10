import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GameProgress } from 'src/entities/game-progress/game-progress.entity';
import { GameScore } from 'src/entities/game-score/game-score.entity';
import { StudentModule } from 'src/student/student.module';
import { GameProgressController } from './game-progress.controller';
import { GameProgressService } from './game-progress.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([GameProgress, GameScore]),
    StudentModule,
  ],
  controllers: [GameProgressController],
  providers: [GameProgressService],
})
export class GameProgressModule {}

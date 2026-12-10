import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GameProgress } from 'src/entities/game-progress/game-progress.entity';
import { GameScore } from 'src/entities/game-score/game-score.entity';
import { GetGameProgressDto } from './dto/get-game-progress.dto';
import { SaveGameProgressDto } from './dto/save-game-progress.dto';
import { StudentService } from 'src/student/student.service';

@Injectable()
export class GameProgressService {
  constructor(
    @InjectRepository(GameProgress)
    private readonly progressRepo: Repository<GameProgress>,
    @InjectRepository(GameScore)
    private readonly scoreRepo: Repository<GameScore>,
    private readonly studentService: StudentService,
  ) {}

  private normalizePartId(partId?: string) {
    return partId?.trim() || 'default';
  }

  private isEphemeralPlayerId(playerId: string) {
    const id = playerId.trim().toLowerCase();
    return !id || id === 'guest' || id === 'anonymous';
  }

  private async findProgressRow(playerId: string, unitSlug: string, partId: string) {
    // Exact match first, then case-insensitive (cross-device / typing variants).
    const exact = await this.progressRepo.findOne({
      where: { playerId, unitSlug, partId },
    });
    if (exact) return exact;

    return this.progressRepo
      .createQueryBuilder('p')
      .where('LOWER(p.playerId) = LOWER(:playerId)', { playerId })
      .andWhere('p.unitSlug = :unitSlug', { unitSlug })
      .andWhere('p.partId = :partId', { partId })
      .getOne();
  }

  private async scoresForUnit(
    studentId: string | null | undefined,
    unitSlug: string,
    partId: string,
  ): Promise<Record<string, number>> {
    if (!studentId) return {};

    const rows = await this.scoreRepo.find({
      where: { studentId, unitSlug, partId },
    });

    const scores: Record<string, number> = {};
    for (const row of rows) {
      if (row.gameType) {
        scores[row.gameType] = row.bestScore ?? 0;
      }
    }
    return scores;
  }

  private async toResponse(row: GameProgress) {
    const scores = await this.scoresForUnit(
      row.studentId,
      row.unitSlug,
      row.partId,
    );

    return {
      id: row.id,
      playerId: row.playerId,
      unitSlug: row.unitSlug,
      partId: row.partId,
      bookname: row.bookname,
      progress: row.progress ?? {},
      scores,
      updatedAt: row.updateAt,
    };
  }

  async saveProgress(dto: SaveGameProgressDto) {
    const rawPlayerId = dto.playerId.trim();
    if (this.isEphemeralPlayerId(rawPlayerId)) {
      // Không ghi cloud cho guest/anonymous — tránh "rác" và lệch sync tài khoản.
      return {
        id: '',
        playerId: rawPlayerId,
        unitSlug: dto.unitSlug.trim(),
        partId: this.normalizePartId(dto.partId),
        bookname: dto.bookname.trim(),
        progress: dto.progress ?? {},
        scores: {},
      };
    }

    const unitSlug = dto.unitSlug.trim();
    const partId = this.normalizePartId(dto.partId);
    const bookname = dto.bookname.trim();

    const student = await this.studentService.resolveActiveStudent(rawPlayerId);
    const playerId = student?.playerId ?? rawPlayerId;

    const existing = await this.findProgressRow(playerId, unitSlug, partId);

    if (!existing) {
      const created = this.progressRepo.create({
        playerId,
        unitSlug,
        partId,
        bookname,
        progress: dto.progress ?? {},
        studentId: student?.id ?? null,
        student: student ?? null,
      });

      const saved = await this.progressRepo.save(created);
      return this.toResponse(saved);
    }

    // Merge progress: keep any previously completed game as true
    existing.playerId = playerId;
    existing.bookname = bookname;
    existing.progress = {
      ...(existing.progress || {}),
      ...(dto.progress || {}),
    };

    // Ensure completed flags stay true when merging
    for (const [key, value] of Object.entries(dto.progress || {})) {
      if (value) existing.progress[key] = true;
    }

    existing.studentId = student?.id ?? null;
    existing.student = student ?? null;

    const saved = await this.progressRepo.save(existing);
    return this.toResponse(saved);
  }

  async getProgress(dto: GetGameProgressDto) {
    const rawPlayerId = dto.playerId.trim();
    if (this.isEphemeralPlayerId(rawPlayerId)) {
      return null;
    }

    const unitSlug = dto.unitSlug.trim();
    const partId = this.normalizePartId(dto.partId);

    const student = await this.studentService.resolveActiveStudent(rawPlayerId, {
      createFromUser: false,
    });
    const playerId = student?.playerId ?? rawPlayerId;

    const row = await this.findProgressRow(playerId, unitSlug, partId);
    if (row) {
      return this.toResponse(row);
    }

    // Chưa có hàng progress nhưng đã có điểm BXH → vẫn trả scores + suy ra progress.
    if (student) {
      const scores = await this.scoresForUnit(student.id, unitSlug, partId);
      const progress: Record<string, boolean> = {};
      for (const [gameType, score] of Object.entries(scores)) {
        if (score > 0) progress[gameType] = true;
      }
      if (Object.keys(progress).length === 0) return null;

      return {
        id: '',
        playerId: student.playerId,
        unitSlug,
        partId,
        bookname: '',
        progress,
        scores,
      };
    }

    return null;
  }

  async clearProgress(dto: GetGameProgressDto) {
    const rawPlayerId = dto.playerId.trim();
    const unitSlug = dto.unitSlug.trim();
    const partId = this.normalizePartId(dto.partId);

    const student = await this.studentService.resolveActiveStudent(rawPlayerId, {
      createFromUser: false,
    });
    const playerId = student?.playerId ?? rawPlayerId;

    const row = await this.findProgressRow(playerId, unitSlug, partId);
    if (!row) {
      throw new NotFoundException('Không tìm thấy tiến độ cần xoá');
    }

    await this.progressRepo.delete({ id: row.id });
    return { deleted: true };
  }
}

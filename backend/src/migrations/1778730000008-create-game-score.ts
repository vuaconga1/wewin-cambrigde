import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

/**
 * Lifetime best scores per student + game.
 * Required by LeaderboardService.submitBestScore / getTop.
 * Production was missing this table → submit/top returned 500.
 */
export class CreateGameScore1778730000008 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.hasTable('game_score');
    if (exists) return;

    await queryRunner.createTable(
      new Table({
        name: 'game_score',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'uuid_generate_v4()',
          },
          {
            name: 'game_key',
            type: 'varchar',
            length: '160',
          },
          {
            name: 'unit_slug',
            type: 'varchar',
            length: '80',
          },
          {
            name: 'part_id',
            type: 'varchar',
            length: '40',
          },
          {
            name: 'game_type',
            type: 'varchar',
            length: '40',
          },
          {
            name: 'best_score',
            type: 'int',
            default: 0,
          },
          {
            name: 'student_id',
            type: 'uuid',
          },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
        uniques: [
          {
            name: 'UQ_game_score_game_key_student',
            columnNames: ['game_key', 'student_id'],
          },
        ],
      }),
    );

    await queryRunner.createIndex(
      'game_score',
      new TableIndex({
        name: 'IDX_game_score_unit_part_type',
        columnNames: ['unit_slug', 'part_id', 'game_type'],
      }),
    );

    await queryRunner.createForeignKey(
      'game_score',
      new TableForeignKey({
        columnNames: ['student_id'],
        referencedTableName: 'student',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('game_score', true);
  }
}

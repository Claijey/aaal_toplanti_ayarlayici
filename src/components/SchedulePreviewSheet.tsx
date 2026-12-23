import type { Analysis, ClassSchedule } from '../lib/types';
import { SchedulePreviewView } from './SchedulePreviewView';
import { Sheet } from './Sheet';

interface SchedulePreviewSheetProps {
  schedule: ClassSchedule | null;
  analysis: Analysis;
  onClose: () => void;
}

export function SchedulePreviewSheet({
  schedule,
  analysis,
  onClose,
}: SchedulePreviewSheetProps) {
  if (!schedule) return null;

  return (
    <Sheet
      open={Boolean(schedule)}
      onClose={onClose}
      title={`${schedule.name} Ders Programı`}
      subtitle={[
        schedule.classTeacher && `Sınıf Öğrt.: ${schedule.classTeacher}`,
        schedule.date && `Tarih: ${schedule.date}`,
        `${schedule.totalHours} saat`,
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      <SchedulePreviewView schedule={schedule} analysis={analysis} />
    </Sheet>
  );
}

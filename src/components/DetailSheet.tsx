import { useEffect, useState } from 'react';
import { ClipboardList, Download } from 'lucide-react';
import { MODE_LABEL } from '../lib/constants';
import { periodRange, timeRange } from '../lib/optimizer';
import type { Analysis, Candidate, ClassSchedule, ClubProfile } from '../lib/types';
import { CandidateDetailView } from './CandidateDetailView';
import { Sheet } from './Sheet';

interface DetailSheetProps {
  candidate: Candidate | null;
  profile: ClubProfile;
  classes: ClassSchedule[];
  analysis: Analysis;
  totalMembers: number;
  lunch: { start: string; end: string; afterPeriod: number } | null;
  onUseForActivity?: (c: Candidate) => void;
  onClose: () => void;
}

export function DetailSheet({
  candidate,
  profile,
  classes,
  analysis,
  totalMembers,
  lunch,
  onUseForActivity,
  onClose,
}: DetailSheetProps) {
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setPreviewOpen(false);
  }, [candidate?.key]);

  return (
    <Sheet
      open={Boolean(candidate)}
      onClose={onClose}
      title={candidate ? `${candidate.dayName} · ${timeRange(candidate)}` : ''}
      subtitle={
        candidate
          ? `${periodRange(candidate)} · ${candidate.modes.map((m) => MODE_LABEL[m]).join(', ')}`
          : undefined
      }
      footer={
        candidate ? (
          <div className="space-y-2">
            {onUseForActivity && (
              <button
                type="button"
                onClick={() => onUseForActivity(candidate)}
                className="press-scale flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-fill text-[14px] font-semibold text-label"
              >
                <ClipboardList size={16} strokeWidth={1.75} />
                Faaliyet Raporunda Kullan
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="press-scale flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-white"
            >
              <Download size={17} strokeWidth={1.75} />
              Özet Görseli İndir
            </button>
          </div>
        ) : undefined
      }
    >
      {candidate && (
        <CandidateDetailView
          candidate={candidate}
          profile={profile}
          classes={classes}
          analysis={analysis}
          totalMembers={totalMembers}
          lunch={lunch}
          showActions={false}
          externalPreviewOpen={previewOpen}
          onExternalPreviewClose={() => setPreviewOpen(false)}
        />
      )}
    </Sheet>
  );
}

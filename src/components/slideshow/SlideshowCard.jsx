import { useNavigate } from 'react-router-dom';
import { Clapperboard } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card, CardTitle } from '../ui/Card';

/**
 * The way into the slideshow maker from a service.
 *
 * ponytail: a link, not a list. Pamphlets get a list because they are rows in a table;
 * slideshows are never saved, so there is nothing here to enumerate -- and a card showing
 * "0 slideshows" forever would be a lie about a feature that works.
 */
export function SlideshowCard({ serviceId }) {
  const navigate = useNavigate();

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <CardTitle>Slideshow</CardTitle>
        <p className="mt-1 max-w-[54ch] text-xs text-muted">
          Photographs and a song, compiled into one video for the service. Built on this
          computer and downloaded when it is done — nothing is uploaded or kept.
        </p>
      </div>
      <Button variant="secondary" onClick={() => navigate(`/services/${serviceId}/slideshow`)}>
        <Clapperboard size={14} /> Make a slideshow
      </Button>
    </Card>
  );
}

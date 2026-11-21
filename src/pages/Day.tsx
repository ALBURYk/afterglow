import { useParams } from 'react-router-dom';

export function Day() {
  const { id } = useParams();
  return (
    <section>
      <h1 className="font-display text-5xl">Папка дня</h1>
      <p className="mt-4 opacity-60">id: {id}</p>
    </section>
  );
}

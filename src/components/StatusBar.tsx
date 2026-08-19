type StatusBarProps = {
  line: number;
  column: number;
  chars: number;
  words: number;
};

export function StatusBar({ line, column, chars, words }: StatusBarProps) {
  return (
    <footer className="status-bar">
      <span>
        Line {line}, Column {column}
      </span>
      <span>
        Chars {chars}, Words {words}
      </span>
    </footer>
  );
}

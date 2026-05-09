import { Node, SyntaxKind, type CallExpression } from 'ts-morph';

const CONTEXT_BOUNDARIES = new Set([
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.ArrowFunction,
  SyntaxKind.FunctionExpression,
  SyntaxKind.Constructor,
]);

export function extractContextBlock(node: CallExpression): string {
  let current: Node | undefined = node.getParent();

  while (current) {
    if (CONTEXT_BOUNDARIES.has(current.getKind())) {
      return current.getFullText().trim();
    }

    if (current.getKind() === SyntaxKind.VariableDeclaration) {
      const statement = current.getParent()?.getParent();
      if (statement && Node.isVariableStatement(statement)) {
        return statement.getFullText().trim();
      }
    }

    current = current.getParent();
  }

  return node.getFullText().trim();
}

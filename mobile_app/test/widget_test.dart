import 'package:flutter_test/flutter_test.dart';
import 'package:nkd_crm/app.dart';

void main() {
  testWidgets('NkdCrmApp builds without crashing', (WidgetTester tester) async {
    await tester.pumpWidget(const NkdCrmApp());
    expect(find.byType(NkdCrmApp), findsOneWidget);
  });
}

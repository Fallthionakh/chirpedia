"""Run with python3 -m unittest discover -s tests.

Checks the deployed policies, not a copy of the application's permissions.
"""
import subprocess
import unittest


class InterventionTypePermissionsTest(unittest.TestCase):
    def test_secretary_can_add_intervention_types(self):
        query = """
        SELECT CASE WHEN
          has_table_privilege('authenticated', 'public.types_interventions', 'INSERT')
          AND has_table_privilege('authenticated', 'public.types_interventions', 'SELECT')
          AND EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public' AND tablename = 'types_interventions'
              AND cmd = 'INSERT' AND roles = ARRAY['authenticated']::name[]
              AND with_check = 'has_role(auth.uid(), ''secretaire''::app_role)'
          )
        THEN 'SECRETARY_ADD_ALLOWED' ELSE 'SECRETARY_ADD_DENIED' END AS result
        """
        result = subprocess.run(
            ['lovable', 'supabase', 'query', query, '--json'],
            capture_output=True, text=True, check=True,
        )
        self.assertIn('SECRETARY_ADD_ALLOWED', result.stdout)


if __name__ == '__main__':
    unittest.main()
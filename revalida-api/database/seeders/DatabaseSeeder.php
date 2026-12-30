<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        User::updateOrCreate([
            'email' => 'test@example.com',
        ], [
            'name' => 'Test User',
            'password' => 'password123',
            'is_active' => true,
            'is_admin' => false,
            'question_text_size' => 22,
            'monthly_question_limit' => 1000,
            'current_plan_code' => 'free',
            'current_plan_name' => 'Grátis',
            'current_plan_price_cents' => 0,
            'plan_activated_at' => Carbon::now(),
            'current_plans_by_category' => [
                'revalida' => [
                    'code' => 'free',
                    'activated_at' => Carbon::now()->toIso8601String(),
                    'monthly_simulation_limit' => null,
                ],
                'estudo_geral' => [
                    'code' => 'free_geral',
                    'activated_at' => Carbon::now()->toIso8601String(),
                    'monthly_simulation_limit' => null,
                ],
            ],
        ]);
    }
}

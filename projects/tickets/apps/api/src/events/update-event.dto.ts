import { IsInt, IsOptional, IsString, Length, Min } from 'class-validator';

export class UpdateEventDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  venue?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceCents?: number;
}

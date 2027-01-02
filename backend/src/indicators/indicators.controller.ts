import { Controller, Get, Param, Query } from '@nestjs/common';
import { IndicatorsService } from './indicators.service';
import { IndicatorQueryDto, ObservationQueryDto } from './dto/indicator.dto';

/**
 * 지표 API. 읽기만(approved 만 공개). 값은 사람이 자료 파일에 옮긴 것을 collect:indicators 가 싣는다.
 *  GET  /api/indicators            목록(domain 필터)
 *  GET  /api/observations          관측치 목록(indicator·geo 필터)
 *  GET  /api/indicators/:idOrCode  상세 + 관측치 시계열
 *  GET  /api/indicators/releases   발표는 나왔고 값은 아직인 지표
 */
@Controller('api')
export class IndicatorsController {
  constructor(private readonly indicatorsService: IndicatorsService) {}

  @Get('indicators')
  findAll(@Query() query: IndicatorQueryDto) {
    return this.indicatorsService.findAll(query);
  }

  @Get('observations')
  findObservations(@Query() query: ObservationQueryDto) {
    return this.indicatorsService.findObservations(query);
  }

  /** 발표는 나왔고 값은 아직인 지표 · 값을 옮긴 날 · 감시가 돈 날 (indicators/:idOrCode 보다 먼저) */
  @Get('indicators/releases')
  releases() {
    return this.indicatorsService.releases();
  }

  @Get('indicators/:idOrCode')
  findOne(@Param('idOrCode') idOrCode: string) {
    return this.indicatorsService.findOne(idOrCode);
  }
}
